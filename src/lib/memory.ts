import { MAX_CATALOG, MAX_HISTORY_TURNS } from "./persona";

export type MemoryPage = {
  id: number;
  createdAt: string;
  transcript: string;
  reply: string;
  /** data URL thumbnail optional — not stored large */
  gist: string;
};

const KEY = "riddle.memories.v1";
const ID_KEY = "riddle.memories.nextId";

function load(): MemoryPage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemoryPage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(pages: MemoryPage[]) {
  localStorage.setItem(KEY, JSON.stringify(pages.slice(-400)));
}

function nextId(): number {
  const n = parseInt(localStorage.getItem(ID_KEY) || "1", 10) || 1;
  localStorage.setItem(ID_KEY, String(n + 1));
  return n;
}

export function listMemories(): MemoryPage[] {
  return load().slice().reverse(); // newest first
}

export function addMemory(transcript: string, reply: string): MemoryPage {
  const pages = load();
  const gist =
    transcript.length > 80 ? transcript.slice(0, 77).trim() + "…" : transcript;
  const page: MemoryPage = {
    id: nextId(),
    createdAt: new Date().toISOString(),
    transcript,
    reply,
    gist: gist || "(illegible ink)",
  };
  pages.push(page);
  save(pages);
  return page;
}

export function getMemory(id: number): MemoryPage | undefined {
  return load().find((p) => p.id === id);
}

export function clearMemories() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(ID_KEY);
}

export function catalogForOracle(): {
  lines: string[];
  ids: number[];
  history: { user: string; assistant: string }[];
} {
  const newestFirst = listMemories();
  const catalog = newestFirst.slice(0, MAX_CATALOG);
  const lines = catalog.map((p, i) => {
    const d = new Date(p.createdAt);
    const date = d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return `${i + 1}. the ${date} — ${p.gist}`;
  });
  const ids = catalog.map((p) => p.id);
  // history oldest-first for chat context
  const history = newestFirst
    .slice(0, MAX_HISTORY_TURNS)
    .reverse()
    .map((p) => ({ user: p.transcript, assistant: p.reply }));
  return { lines, ids, history };
}

export function formatDateNatural(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
