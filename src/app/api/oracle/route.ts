import { MEMORY_PROTOCOL, PERSONA } from "@/lib/persona";

export const runtime = "nodejs";
export const maxDuration = 60;

type Body = {
  image: string; // data URL or raw base64 PNG
  history?: { user: string; assistant: string }[];
  catalog?: string[];
  remember?: boolean;
};

function env(name: string, fallback = ""): string {
  return (process.env[name] || fallback).trim();
}

function resolveProvider() {
  const openrouter = env("OPENROUTER_API_KEY") || env("RIDDLE_OPENAI_KEY");
  const openai = env("OPENAI_API_KEY");
  const base =
    env("RIDDLE_OPENAI_BASE") ||
    env("OPENAI_BASE_URL") ||
    (openrouter
      ? "https://openrouter.ai/api/v1"
      : "https://api.openai.com/v1");
  const key = openrouter || openai;
  const model =
    env("RIDDLE_OPENAI_MODEL") ||
    env("OPENAI_MODEL") ||
    (openrouter ? "openai/gpt-4o-mini" : "gpt-4o-mini");
  return { key, base: base.replace(/\/$/, ""), model };
}

export async function POST(req: Request) {
  const { key, base, model } = resolveProvider();
  if (!key) {
    return Response.json(
      {
        error:
          "No vision API key configured. Set OPENROUTER_API_KEY or OPENAI_API_KEY (or RIDDLE_OPENAI_KEY) on the server.",
      },
      { status: 500 },
    );
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }

  if (!body.image) {
    return Response.json({ error: "image required" }, { status: 400 });
  }

  let imageUrl = body.image;
  if (!imageUrl.startsWith("data:")) {
    imageUrl = `data:image/png;base64,${imageUrl}`;
  }

  const remember = body.remember !== false;
  const system = remember ? PERSONA + MEMORY_PROTOCOL : PERSONA;
  const catalog = body.catalog || [];
  const userText =
    catalog.length > 0
      ? `Memory catalog (newest first):\n${catalog.join("\n")}\n\nReply to what is written in the diary.`
      : "Reply to what is written in the diary.";

  type Msg =
    | { role: "system"; content: string }
    | {
        role: "user" | "assistant";
        content:
          | string
          | (
              | { type: "text"; text: string }
              | { type: "image_url"; image_url: { url: string } }
            )[];
      };

  const messages: Msg[] = [{ role: "system", content: system }];

  for (const turn of body.history || []) {
    if (turn.user) messages.push({ role: "user", content: turn.user });
    if (turn.assistant) messages.push({ role: "assistant", content: turn.assistant });
  }

  messages.push({
    role: "user",
    content: [
      { type: "text", text: userText },
      { type: "image_url", image_url: { url: imageUrl } },
    ],
  });

  const maxTokens = parseInt(env("RIDDLE_OPENAI_MAX_TOKENS", "2000"), 10) || 2000;
  const reasoning = env("RIDDLE_OPENAI_REASONING");

  const payload: Record<string, unknown> = {
    model,
    stream: true,
    messages,
    max_tokens: maxTokens,
  };
  if (reasoning) {
    payload.reasoning_effort = reasoning;
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (base.includes("openrouter")) {
    headers["HTTP-Referer"] = env("OPENROUTER_SITE_URL", "https://riddle-diary.vercel.app");
    headers["X-Title"] = "Tom Riddle Diary";
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network error";
    return Response.json({ error: `oracle unreachable: ${msg}` }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    // Retry once with max_completion_tokens for picky providers
    if (upstream.status === 400 && text.includes("max_completion_tokens")) {
      delete payload.max_tokens;
      payload.max_completion_tokens = maxTokens;
      const retry = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      if (!retry.ok || !retry.body) {
        const t2 = await retry.text().catch(() => "");
        return Response.json(
          { error: `oracle refused: ${retry.status} ${t2.slice(0, 400)}` },
          { status: 502 },
        );
      }
      return streamSse(retry.body);
    }
    return Response.json(
      { error: `oracle refused: ${upstream.status} ${text.slice(0, 400)}` },
      { status: 502 },
    );
  }

  return streamSse(upstream.body);
}

function streamSse(body: ReadableStream<Uint8Array>) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      const reader = body.getReader();
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (data === "[DONE]") continue;
            try {
              const json = JSON.parse(data) as {
                choices?: { delta?: { content?: string } }[];
              };
              const frag = json.choices?.[0]?.delta?.content;
              if (frag) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ content: frag })}\n\n`),
                );
              }
            } catch {
              // skip malformed chunk
            }
          }
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
      } catch (e) {
        const msg = e instanceof Error ? e.message : "stream error";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function GET() {
  const { key, base, model } = resolveProvider();
  return Response.json({
    ok: Boolean(key),
    configured: Boolean(key),
    base: key ? base : null,
    model: key ? model : null,
  });
}
