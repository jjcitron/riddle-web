/** Incremental parser for Tom's streamed reply (show directive + ⁂ transcript). */

const SENTINEL = "\u2042"; // ⁂
const SHOW_OPEN = "\u27e6"; // ⟦
const SHOW_CLOSE = "\u27e7"; // ⟧

export type OracleEvent =
  | { type: "ink"; text: string }
  | { type: "show"; index: number }
  | { type: "transcript"; text: string }
  | { type: "error"; message: string };

export class StreamParser {
  private delivered = 0;
  private sentinel: number | null = null;
  private routeChecked = false;
  private emittedAny = false;
  private catalogIds: number[];

  constructor(catalogIds: number[] = []) {
    this.catalogIds = catalogIds;
  }

  advance(full: string, done: boolean): OracleEvent[] {
    const out: OracleEvent[] = [];

    if (this.sentinel === null) {
      const i = full.indexOf(SENTINEL);
      if (i >= 0) this.sentinel = i;
    }
    const effective = this.sentinel ?? full.length;

    if (!this.routeChecked) {
      const lead = full.slice(this.delivered, effective).replace(/^\s+/, "");
      if (lead.startsWith(SHOW_OPEN) || lead.startsWith("[[show")) {
        // Support both fancy brackets and ASCII fallback [[show:N]]
        const fancyClose = lead.indexOf(SHOW_CLOSE);
        const asciiMatch = lead.match(/^\[\[show\s*:\s*(\d+)\]\]/i);
        if (asciiMatch) {
          this.routeChecked = true;
          this.emittedAny = true;
          this.delivered = effective;
          const n = parseInt(asciiMatch[1], 10);
          const id = this.catalogIds[n - 1];
          if (id !== undefined) out.push({ type: "show", index: n });
          else out.push({ type: "error", message: `the diary lost that page (${n})` });
          return this.finish(full, done, out);
        }
        if (fancyClose < 0) {
          if (!done) return out;
          out.push({ type: "error", message: "unfinished conjuring directive" });
          return out;
        }
        const inner = lead.slice(SHOW_OPEN.length, fancyClose);
        const n = parseInt(
          inner.replace(/^show/i, "").replace(/^[:\s]+/, "").trim(),
          10,
        );
        this.routeChecked = true;
        this.emittedAny = true;
        this.delivered = effective;
        if (Number.isFinite(n) && this.catalogIds[n - 1] !== undefined) {
          out.push({ type: "show", index: n });
        } else {
          out.push({ type: "error", message: `the diary lost that page (${inner})` });
        }
        return this.finish(full, done, out);
      } else if (lead.length === 0) {
        if (!done) return out;
        this.routeChecked = true;
      } else {
        this.routeChecked = true;
      }
    }

    if (this.delivered < effective) {
      const cut = sentenceCut(full.slice(0, effective), this.delivered);
      if (cut !== null) {
        const chunk = clean(full.slice(this.delivered, cut));
        if (chunk) {
          this.emittedAny = true;
          out.push({ type: "ink", text: chunk });
        }
        this.delivered = cut;
      }
    }

    return this.finish(full, done, out);
  }

  private finish(full: string, done: boolean, out: OracleEvent[]): OracleEvent[] {
    if (!done) return out;
    const effective = this.sentinel ?? full.length;
    if (this.delivered < effective) {
      const rest = clean(full.slice(this.delivered, effective));
      if (rest) {
        this.emittedAny = true;
        out.push({ type: "ink", text: rest });
      }
      this.delivered = effective;
    }
    if (this.sentinel !== null) {
      const t = full.slice(this.sentinel + SENTINEL.length).trim();
      if (t) out.push({ type: "transcript", text: t });
    }
    if (!this.emittedAny) {
      out.push({ type: "error", message: "empty reply" });
    }
    return out;
  }
}

function sentenceCut(text: string, from: number): number | null {
  const slice = text.slice(from);
  const m = slice.match(/[.!?…]["']?\s+/);
  if (!m || m.index === undefined) return null;
  return from + m.index + m[0].length;
}

function clean(s: string): string {
  return s
    .replace(/⟦[^⟧]*⟧/g, "")
    .replace(/\[\[show\s*:\s*\d+\]\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}
