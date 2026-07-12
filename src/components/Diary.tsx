"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addMemory,
  catalogForOracle,
  clearMemories,
  formatDateNatural,
  getMemory,
  listMemories,
  type MemoryPage,
} from "@/lib/memory";
import { IDLE_MS } from "@/lib/persona";
import { StreamParser } from "@/lib/streamParser";

type Phase =
  | "idle"
  | "writing"
  | "waiting"
  | "drinking"
  | "thinking"
  | "replying"
  | "remembering"
  | "error";

type Point = { x: number; y: number; p: number; t: number };
type Stroke = Point[];

const INK = "rgba(28, 18, 12, 0.92)";
const REPLY_INK = "rgba(22, 32, 72, 0.88)";
const FADED = "rgba(28, 18, 12, 0.28)";

function resizeCanvas(canvas: HTMLCanvasElement, cssW: number, cssH: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  color: string,
) {
  if (stroke.length < 2) {
    if (stroke.length === 1) {
      const p = stroke[0];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, p.p * 2.2), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1];
    const b = stroke[i];
    const w = Math.max(1.1, ((a.p + b.p) / 2) * 3.4);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function redraw(
  ctx: CanvasRenderingContext2D | null,
  strokes: Stroke[],
  color: string,
  w: number,
  h: number,
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  for (const s of strokes) drawStroke(ctx, s, color);
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function writeHandText(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: {
    x: number;
    y: number;
    maxWidth: number;
    lineHeight: number;
    fontSize: number;
    color: string;
    speedMs?: number;
    onProgress?: () => void;
  },
) {
  const {
    x,
    maxWidth,
    lineHeight,
    fontSize,
    color,
    speedMs = 28,
    onProgress,
  } = opts;
  let { y } = opts;
  const handFont =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--font-dancing")
      .trim() || '"Dancing Script", "Segoe Script", cursive';
  const font = `${fontSize}px ${handFont}`;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";

  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  const lines: string[] = [];
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  for (const ln of lines) {
    let drawn = "";
    for (let i = 0; i < ln.length; i++) {
      drawn += ln[i];
      const jitterY = Math.sin(i * 0.7 + y * 0.03) * 0.6;
      ctx.clearRect(x - 2, y - fontSize, maxWidth + 4, lineHeight + 4);
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.fillText(drawn, x + Math.sin(i * 0.35) * 0.4, y + jitterY);
      onProgress?.();
      await sleep(speedMs + (ln[i] === " " ? 10 : 0));
    }
    y += lineHeight;
  }
  return y;
}

export default function Diary() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const userCanvasRef = useRef<HTMLCanvasElement>(null);
  const replyCanvasRef = useRef<HTMLCanvasElement>(null);
  const userCtx = useRef<CanvasRenderingContext2D | null>(null);
  const replyCtx = useRef<CanvasRenderingContext2D | null>(null);

  const strokesRef = useRef<Stroke[]>([]);
  const currentStroke = useRef<Stroke | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const sizeRef = useRef({ w: 0, h: 0 });
  const abortRef = useRef<AbortController | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("Write with your pen. Rest it to let the diary drink.");
  const [showGuide, setShowGuide] = useState(false);
  const [memories, setMemories] = useState<MemoryPage[]>([]);
  const [remembering, setRemembering] = useState<MemoryPage | null>(null);
  const [oracleOk, setOracleOk] = useState<boolean | null>(null);

  const setPhaseBoth = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const layout = useCallback(() => {
    const wrap = wrapRef.current;
    const uc = userCanvasRef.current;
    const rc = replyCanvasRef.current;
    if (!wrap || !uc || !rc) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(480, Math.floor(rect.height));
    sizeRef.current = { w, h };
    userCtx.current = resizeCanvas(uc, w, h);
    replyCtx.current = resizeCanvas(rc, w, h);
    redraw(userCtx.current, strokesRef.current, INK, w, h);
  }, []);

  useEffect(() => {
    layout();
    const ro = new ResizeObserver(() => layout());
    if (wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener("orientationchange", layout);
    return () => {
      ro.disconnect();
      window.removeEventListener("orientationchange", layout);
    };
  }, [layout]);

  useEffect(() => {
    setMemories(listMemories());
    fetch("/api/oracle")
      .then((r) => r.json())
      .then((j: { configured?: boolean }) => setOracleOk(Boolean(j.configured)))
      .catch(() => setOracleOk(false));
  }, []);

  const clearIdle = () => {
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
  };

  const pointerPos = (e: React.PointerEvent): Point => {
    const canvas = userCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const pressure =
      e.pointerType === "pen"
        ? e.pressure > 0
          ? e.pressure
          : 0.5
        : e.buttons
          ? 0.45
          : 0.35;
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: Math.min(1, Math.max(0.08, pressure)),
      t: performance.now(),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (
      phaseRef.current === "drinking" ||
      phaseRef.current === "thinking" ||
      phaseRef.current === "replying" ||
      phaseRef.current === "remembering"
    ) {
      return;
    }
    // If viewing a memory, any pen touch returns to today
    if (remembering) {
      setRemembering(null);
      const { w, h } = sizeRef.current;
      replyCtx.current?.clearRect(0, 0, w, h);
      setPhaseBoth("idle");
      setStatus("Write with your pen. Rest it to let the diary drink.");
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    clearIdle();
    setPhaseBoth("writing");
    setStatus("Ink flows…");
    const p = pointerPos(e);
    currentStroke.current = [p];
    if (userCtx.current) drawStroke(userCtx.current, [p], INK);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!currentStroke.current) return;
    if (e.buttons === 0 && e.pointerType !== "pen") return;
    // eraser via barrel button (buttons === 32) or pen eraser tip
    const isEraser =
      e.pointerType === "pen" &&
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((e as any).buttons === 32 || (e as any).button === 5);
    const p = pointerPos(e);
    if (isEraser) {
      // simple erase: drop nearby stroke points
      strokesRef.current = strokesRef.current
        .map((s) => s.filter((pt) => Math.hypot(pt.x - p.x, pt.y - p.y) > 18))
        .filter((s) => s.length > 0);
      const { w, h } = sizeRef.current;
      redraw(userCtx.current, strokesRef.current, INK, w, h);
      return;
    }
    const stroke = currentStroke.current;
    const last = stroke[stroke.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.6) return;
    stroke.push(p);
    if (userCtx.current) drawStroke(userCtx.current, [last, p], INK);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!currentStroke.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    strokesRef.current.push(currentStroke.current);
    currentStroke.current = null;
    setPhaseBoth("waiting");
    setStatus("Resting the pen…");
    clearIdle();
    idleTimer.current = setTimeout(() => {
      void commitPage();
    }, IDLE_MS);
  };

  const fadeUserInk = async () => {
    const canvas = userCanvasRef.current;
    if (!canvas) return;
    setPhaseBoth("drinking");
    setStatus("The diary drinks your ink…");
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      canvas.style.opacity = String(1 - i / steps);
      await sleep(42);
    }
  };

  const commitPage = async () => {
    if (strokesRef.current.length === 0) {
      setPhaseBoth("idle");
      setStatus("Write with your pen. Rest it to let the diary drink.");
      return;
    }
    if (phaseRef.current === "thinking" || phaseRef.current === "replying") return;

    const uc = userCanvasRef.current;
    if (!uc) return;

    // Snapshot BEFORE fade (need opaque ink for vision)
    uc.style.opacity = "1";
    const snapshot = uc.toDataURL("image/png");

    await fadeUserInk();

    setPhaseBoth("thinking");
    setStatus("The page thinks…");

    const { w, h } = sizeRef.current;
    replyCtx.current?.clearRect(0, 0, w, h);

    const { lines, ids, history } = catalogForOracle();
    const parser = new StreamParser(ids);
    let full = "";
    let replyText = "";
    let transcript = "";
    let writeY = Math.max(48, h * 0.12);
    const marginX = Math.max(28, w * 0.08);
    const maxWidth = w - marginX * 2;
    const fontSize = Math.max(26, Math.min(40, w * 0.045));
    const lineHeight = fontSize * 1.35;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const res = await fetch("/api/oracle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: snapshot,
          history,
          catalog: lines,
          remember: true,
        }),
        signal: ac.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `oracle ${res.status}`);
      }

      if (!res.body) throw new Error("empty oracle stream");

      setPhaseBoth("replying");
      setStatus("Ink answers…");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      const handleEvents = async (done: boolean) => {
        const events = parser.advance(full, done);
        for (const ev of events) {
          if (ev.type === "ink") {
            replyText = (replyText + " " + ev.text).trim();
            if (replyCtx.current) {
              writeY = await writeHandText(replyCtx.current, ev.text, {
                x: marginX,
                y: writeY,
                maxWidth,
                lineHeight,
                fontSize,
                color: REPLY_INK,
                speedMs: 22,
              });
              writeY += lineHeight * 0.25;
            }
          } else if (ev.type === "show") {
            const page = getMemory(ids[ev.index - 1]);
            if (page) {
              await showMemoryPage(page);
              return "shown";
            }
            setStatus("That page is lost to the diary.");
          } else if (ev.type === "transcript") {
            transcript = ev.text;
          } else if (ev.type === "error") {
            setStatus(ev.message);
          }
        }
        return null;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const chunks = buf.split("\n\n");
        buf = chunks.pop() || "";
        for (const chunk of chunks) {
          const line = chunk
            .split("\n")
            .map((l) => l.trim())
            .find((l) => l.startsWith("data:"));
          if (!line) continue;
          const data = line.slice(5).trim();
          try {
            const json = JSON.parse(data) as {
              content?: string;
              done?: boolean;
              error?: string;
            };
            if (json.error) throw new Error(json.error);
            if (json.content) {
              full += json.content;
              const r = await handleEvents(false);
              if (r === "shown") {
                // clear user strokes after conjure
                strokesRef.current = [];
                uc.style.opacity = "0";
                return;
              }
            }
          } catch (e) {
            if (e instanceof SyntaxError) continue;
            throw e;
          }
        }
      }
      await handleEvents(true);

      // Persist memory
      const finalTranscript =
        transcript ||
        (replyText ? "(untranscribed ink)" : "(blank page)");
      const finalReply =
        replyText ||
        "The ink blurred, and I could not read what you wrote.";
      if (replyText || transcript) {
        addMemory(finalTranscript, finalReply);
        setMemories(listMemories());
      }

      // Fade reply slowly, clear user layer for next page
      await sleep(1600);
      await fadeReplySoft();
      strokesRef.current = [];
      userCtx.current?.clearRect(0, 0, w, h);
      uc.style.opacity = "1";
      setPhaseBoth("idle");
      setStatus("Write with your pen. Rest it to let the diary drink.");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const msg = e instanceof Error ? e.message : "the diary fell silent";
      setPhaseBoth("error");
      setStatus(msg);
      // restore user ink
      uc.style.opacity = "1";
      const { w: ww, h: hh } = sizeRef.current;
      redraw(userCtx.current, strokesRef.current, INK, ww, hh);
      if (replyCtx.current) {
        replyCtx.current.clearRect(0, 0, ww, hh);
        await writeHandText(replyCtx.current, msg, {
          x: marginX,
          y: Math.max(48, hh * 0.2),
          maxWidth,
          lineHeight,
          fontSize: Math.max(22, fontSize * 0.9),
          color: "rgba(90, 24, 24, 0.9)",
          speedMs: 12,
        });
      }
    }
  };

  const fadeReplySoft = async () => {
    const canvas = replyCanvasRef.current;
    if (!canvas) return;
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      canvas.style.opacity = String(1 - i / steps);
      await sleep(50);
    }
    const { w, h } = sizeRef.current;
    replyCtx.current?.clearRect(0, 0, w, h);
    canvas.style.opacity = "1";
  };

  const showMemoryPage = async (page: MemoryPage) => {
    setPhaseBoth("remembering");
    setRemembering(page);
    setStatus(`A page rises through the paper — ${formatDateNatural(page.createdAt)}`);
    const { w, h } = sizeRef.current;
    const rc = replyCtx.current;
    const uc = userCanvasRef.current;
    if (rc) {
      rc.clearRect(0, 0, w, h);
      const marginX = Math.max(28, w * 0.08);
      const maxWidth = w - marginX * 2;
      const fontSize = Math.max(24, Math.min(36, w * 0.04));
      const lineHeight = fontSize * 1.35;
      let y = Math.max(40, h * 0.1);
      rc.font = `italic ${Math.round(fontSize * 0.55)}px Georgia, serif`;
      rc.fillStyle = FADED;
      rc.fillText(formatDateNatural(page.createdAt), marginX, y);
      y += lineHeight * 1.2;
      y = await writeHandText(rc, page.transcript || "(your ink, faded)", {
        x: marginX,
        y,
        maxWidth,
        lineHeight,
        fontSize,
        color: FADED,
        speedMs: 14,
      });
      y += lineHeight * 0.8;
      y = await writeHandText(rc, page.reply, {
        x: marginX,
        y,
        maxWidth,
        lineHeight,
        fontSize,
        color: "rgba(22, 32, 72, 0.55)",
        speedMs: 18,
      });
    }
    if (uc) {
      strokesRef.current = [];
      uc.style.opacity = "0";
    }
    setStatus("Touch the page to return to today.");
  };

  const newPage = () => {
    clearIdle();
    abortRef.current?.abort();
    strokesRef.current = [];
    currentStroke.current = null;
    setRemembering(null);
    const { w, h } = sizeRef.current;
    userCtx.current?.clearRect(0, 0, w, h);
    replyCtx.current?.clearRect(0, 0, w, h);
    if (userCanvasRef.current) userCanvasRef.current.style.opacity = "1";
    if (replyCanvasRef.current) replyCanvasRef.current.style.opacity = "1";
    setPhaseBoth("idle");
    setStatus("Write with your pen. Rest it to let the diary drink.");
  };

  const onGuide = () => setShowGuide((v) => !v);

  const busy =
    phase === "drinking" ||
    phase === "thinking" ||
    phase === "replying" ||
    phase === "remembering";

  return (
    <div className="diary-root">
      <header className="diary-header">
        <div className="title-block">
          <h1>The Diary</h1>
          <p className="subtitle">T. M. Riddle — write, rest the pen, wait</p>
        </div>
        <div className="header-actions">
          <button type="button" onClick={onGuide} className="ghost-btn">
            ?
          </button>
          <button type="button" onClick={newPage} className="ghost-btn" disabled={busy}>
            New page
          </button>
        </div>
      </header>

      <div className="diary-stage" ref={wrapRef}>
        <div className="parchment" aria-hidden />
        <canvas ref={replyCanvasRef} className="layer reply-layer" />
        <canvas
          ref={userCanvasRef}
          className="layer user-layer"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {phase === "thinking" && (
          <div className="thinking-veil" aria-live="polite">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
        )}
      </div>

      <footer className="diary-footer">
        <p className={`status phase-${phase}`}>{status}</p>
        <p className="oracle-pill">
          {oracleOk === null
            ? "checking oracle…"
            : oracleOk
              ? "oracle ready"
              : "oracle missing API key"}
          {" · "}
          {memories.length} remembered
        </p>
      </footer>

      {showGuide && (
        <div className="guide-modal" role="dialog" aria-label="How to use the diary">
          <div className="guide-card">
            <h2>How the diary works</h2>
            <ul>
              <li>
                Write with your stylus (or finger / mouse). Pressure thickens the
                ink on supported pens.
              </li>
              <li>
                Rest the pen for ~3 seconds — the page drinks your ink and Tom
                answers in a flowing hand.
              </li>
              <li>
                Write <em>what do you remember?</em> for a handwritten index of
                past pages.
              </li>
              <li>
                Write <em>show me what I wrote about…</em> to conjure a past
                page. Touch the page to return.
              </li>
              <li>Flip to the eraser tip (or pen button) to erase strokes.</li>
              <li>
                Built for TCL NXTPAPER / paper-like Android tablets. Works best
                full-screen in Chrome.
              </li>
            </ul>
            <p className="credit">
              Inspired by{" "}
              <a
                href="https://github.com/MaximeRivest/riddle"
                target="_blank"
                rel="noreferrer"
              >
                MaximeRivest/riddle
              </a>{" "}
              (reMarkable). Web port for personal use.
            </p>
            <div className="guide-actions">
              <button
                type="button"
                className="ghost-btn danger"
                onClick={() => {
                  if (confirm("Forget every page?")) {
                    clearMemories();
                    setMemories([]);
                  }
                }}
              >
                Forget all memories
              </button>
              <button type="button" className="ghost-btn" onClick={() => setShowGuide(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
