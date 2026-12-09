// The user's explicit layout choices: pins (in order) and hides. Kept apart from usage
// scoring (personalize/), so "Reset layout" and "Clear my usage data" stay independent.

export interface LayoutPrefs { pinned: string[]; hidden: string[] }

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const EMPTY: LayoutPrefs = { pinned: [], hidden: [] };
const isStr = (x: unknown): x is string => typeof x === "string";

export function createLayoutPrefs(storage: KV | null = typeof localStorage !== "undefined" ? localStorage : null, key = "morph:layout") {
  const listeners = new Set<() => void>();
  let prefs: LayoutPrefs = load();

  function load(): LayoutPrefs {
    try {
      const p = JSON.parse(storage?.getItem(key) ?? "null");
      if (p && Array.isArray(p.pinned) && Array.isArray(p.hidden)) return { pinned: p.pinned.filter(isStr), hidden: p.hidden.filter(isStr) };
    } catch { /* corrupt entry: start clean */ }
    return EMPTY;
  }
  function save(next: LayoutPrefs) {
    prefs = next;
    try { storage?.setItem(key, JSON.stringify(prefs)); } catch { /* storage full or blocked: keep in memory */ }
    listeners.forEach(l => l());
  }
  const without = (xs: string[], id: string) => xs.filter(x => x !== id);

  return {
    get: () => prefs,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
    pin: (id: string) => save({ pinned: [...without(prefs.pinned, id), id], hidden: without(prefs.hidden, id) }),
    unpin: (id: string) => save({ ...prefs, pinned: without(prefs.pinned, id) }),
    hide: (id: string) => save({ pinned: without(prefs.pinned, id), hidden: [...without(prefs.hidden, id), id] }),
    /** Move a pinned widget one place earlier (-1) or later (+1) among the pins. */
    move(id: string, dir: -1 | 1) {
      const i = prefs.pinned.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prefs.pinned.length) return;
      const pinned = [...prefs.pinned];
      [pinned[i], pinned[j]] = [pinned[j], pinned[i]];
      save({ ...prefs, pinned });
    },
    reset() {
      try { storage?.removeItem(key); } catch { /* ignore */ }
      prefs = EMPTY;
      listeners.forEach(l => l());
    },
  };
}

export type LayoutPrefsStore = ReturnType<typeof createLayoutPrefs>;

/**
 * Personal-grid order: pins first (pin order), then the session's ranked order, minus hidden.
 * `ranked` is computed once per session, so pinning or hiding never reshuffles the rest.
 */
export function personalOrder(ranked: string[], prefs: LayoutPrefs, allowed: Set<string>): string[] {
  const pinned = prefs.pinned.filter(id => allowed.has(id) && !prefs.hidden.includes(id));
  return [...pinned, ...ranked.filter(id => !pinned.includes(id) && !prefs.hidden.includes(id))];
}
