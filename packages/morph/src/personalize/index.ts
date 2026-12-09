// Usage-based ranking (plan Decision 6). Implements RankProvider. Local only: events live in
// this browser's IndexedDB and never leave it; the user can clear, export or turn it off.
import type { RankProvider, UsageEvent } from "../core/morph.js";

export const WEIGHTS: Record<UsageEvent["type"], number> = { interact: 3, compose: 2, view: 1, pin: 0, hide: 0 };
export const HALF_LIFE_DAYS = 7;
const DAY = 86_400_000;

type Stored = UsageEvent & { seq: number };

export interface PersonalizerOptions {
  /** IndexedDB factory; null keeps everything in memory. */
  idb?: IDBFactory | null;
  dbName?: string;
  /** Where the on/off switch is kept; null keeps it in memory. */
  flags?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => number;
  cap?: number;
}

/**
 * score(id) = Σ WEIGHTS[type] · 0.5^(ageDays / 7)
 * ponytail: hand-tuned weights and one global half-life; no context (time of day, task) and
 * no learning. Upgrade path: per-context scores or a small bandit if ranking measurably misses.
 */
export function score(events: UsageEvent[], id: string, now: number): number {
  let s = 0;
  for (const e of events) if (e.id === id) s += WEIGHTS[e.type] * 0.5 ** (Math.max(0, now - e.ts) / DAY / HALF_LIFE_DAYS);
  return s;
}

export type Personalizer = ReturnType<typeof createPersonalizer>;

export function createPersonalizer(opts: PersonalizerOptions = {}) {
  const idb = opts.idb === undefined ? (typeof indexedDB !== "undefined" ? indexedDB : null) : opts.idb;
  const flags = opts.flags === undefined ? (typeof localStorage !== "undefined" ? localStorage : null) : opts.flags;
  const now = opts.now ?? Date.now;
  const cap = opts.cap ?? 2000;
  const flagKey = "morph:personalize";
  let events: Stored[] = [];
  let seq = 0;
  let enabled = flags?.getItem(flagKey) !== "off";
  let db: IDBDatabase | null = null;

  const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
  const store = (mode: IDBTransactionMode) => db!.transaction("events", mode).objectStore("events");

  const ready: Promise<void> = (async () => {
    if (!idb) return;
    try {
      const open = idb.open(opts.dbName ?? "morph-usage", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("events", { keyPath: "seq" });
      db = await req(open);
      events = (await req(store("readonly").getAll())) as Stored[];
      seq = events.at(-1)?.seq ?? 0;
    } catch (error) {
      db = null; // private mode or blocked: work in memory
      console.warn("Morph personalization: IndexedDB unavailable, using memory only.", error);
    }
  })();

  function add(list: UsageEvent[]) {
    const stored = list.map(({ id, type, ts }) => ({ id, type, ts, seq: ++seq }));
    events.push(...stored);
    const trimmed = events.length > cap ? events.splice(0, events.length - cap) : [];
    if (!db) return;
    try {
      const s = store("readwrite");
      for (const e of stored) if (!trimmed.includes(e)) s.put(e);
      if (trimmed.length) s.delete(IDBKeyRange.upperBound(trimmed.at(-1)!.seq));
    } catch (error) { console.warn("Morph personalization: could not save usage.", error); }
  }

  const api: RankProvider & {
    ready: Promise<void>;
    clear(): Promise<void>;
    setEnabled(on: boolean): void;
    isEnabled(): boolean;
    exportJson(): string;
    seed(events: UsageEvent[]): Promise<void>;
    flush(): Promise<void>;
  } = {
    ready,
    record(e) {
      if (!enabled || !(e.type in WEIGHTS)) return;
      // Recording can start before IndexedDB is open; queue behind it.
      pending = pending.then(() => add([e]));
    },
    async rank(ids) {
      await pending;
      if (!enabled) return [...ids];
      const t = now();
      const scores = new Map(ids.map(id => [id, score(events, id, t)]));
      return [...ids].sort((a, b) => scores.get(b)! - scores.get(a)!); // stable: ties keep registry order
    },
    async clear() {
      await pending;
      events = [];
      if (db) await req(store("readwrite").clear());
    },
    setEnabled(on) {
      enabled = on;
      flags?.setItem(flagKey, on ? "on" : "off");
    },
    isEnabled: () => enabled,
    exportJson: () => JSON.stringify(events.map(({ id, type, ts }) => ({ id, type, ts })), null, 2),
    async seed(list) {
      await pending;
      add([...list].sort((a, b) => a.ts - b.ts));
    },
    /** Resolves once every recorded event is in memory (tests, export). */
    flush: () => pending,
  };
  let pending: Promise<void> = ready;
  return api;
}

/**
 * Plausible usage for a demo: `days` days of events, where weights[id] is that component's
 * relative share of activity. Deterministic for a given seed.
 */
export function demoHistory(weights: Record<string, number>, { days = 21, perDay = 12, now = Date.now(), seed = 7 } = {}): UsageEvent[] {
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const ids = Object.keys(weights);
  const total = ids.reduce((t, id) => t + weights[id], 0);
  const pick = () => {
    let r = rand() * total;
    for (const id of ids) if ((r -= weights[id]) < 0) return id;
    return ids.at(-1)!;
  };
  const out: UsageEvent[] = [];
  for (let d = days; d >= 1; d--) {
    for (let i = 0; i < perDay; i++) {
      const r = rand();
      out.push({ id: pick(), type: r < 0.5 ? "view" : r < 0.85 ? "interact" : "compose", ts: now - d * DAY + Math.floor(rand() * DAY) });
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}
