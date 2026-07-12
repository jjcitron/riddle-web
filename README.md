# The Diary — Tom Riddle (web)

Write with your pen. After a pause, the page **drinks your ink**, thinks, and answers in a flowing hand.

Web adaptation of [MaximeRivest/riddle](https://github.com/MaximeRivest/riddle) (MIT) for **TCL NXTPAPER / Next Paper Pro** (and any stylus tablet or browser). Original is reMarkable-native Rust; this is a browser + Vercel version you can open full-screen on the tablet.

## Use on the tablet

1. Open the deployed URL in Chrome.
2. Add to Home screen (optional) for a full-screen app.
3. Prefer **Ink Paper / paper mode** if your TCL supports it.
4. Write with the T-Pen, rest the tip ~3 seconds, wait for the reply.

### Gestures / tips

| Action | Result |
|--------|--------|
| Write, rest pen | Ink fades → Tom replies in cursive |
| *what do you remember?* | Handwritten list of past pages |
| *show me what I wrote about…* | A past page rises through the paper |
| Eraser tip / pen button | Erase strokes |
| **New page** | Clear the sheet |
| **?** | Guide + forget all memories |

Memories stay **only in this browser** (`localStorage`). Clearing site data forgets everything.

## How it works

```
stylus strokes → canvas PNG → /api/oracle (vision LLM) → streamed text
→ animated Dancing Script handwriting on the page
```

Persona and memory protocol adapted from the upstream `oracle.rs`.

## Env (server)

Set one of:

- `OPENROUTER_API_KEY` (recommended) — default model `openai/gpt-4o-mini`
- `OPENAI_API_KEY`
- or `RIDDLE_OPENAI_KEY` + optional `RIDDLE_OPENAI_BASE` / `RIDDLE_OPENAI_MODEL`

Optional:

- `RIDDLE_OPENAI_MAX_TOKENS=2000`
- `RIDDLE_OPENAI_REASONING=low` (thinking models only)

## Local

```bash
npm install
# .env.local
# OPENROUTER_API_KEY=sk-or-...
npm run dev
```

## Deploy (Vercel)

```bash
npx vercel --prod
npx vercel env add OPENROUTER_API_KEY
```

## License

MIT for this web port. Upstream riddle is MIT. Vendor reMarkable pieces are not used here.
