import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createPersonalizer, demoHistory, score } from "../../src/personalize/index.js";
import { createMorph } from "../../src/index.js";

const NOW = Date.UTC(2026, 11, 9);
const DAY = 86_400_000;
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const make = (o: Parameters<typeof createPersonalizer>[0] = {}) => createPersonalizer({ idb: new IDBFactory(), flags: mem(), now: () => NOW, ...o });

describe("score", () => {
  it("halves every 7 days and weights interact > compose > view", () => {
    expect(score([{ id: "a", type: "view", ts: NOW }], "a", NOW)).toBe(1);
    expect(score([{ id: "a", type: "view", ts: NOW - 7 * DAY }], "a", NOW)).toBeCloseTo(0.5);
    expect(score([{ id: "a", type: "interact", ts: NOW }], "a", NOW)).toBe(3);
    expect(score([{ id: "a", type: "compose", ts: NOW }], "a", NOW)).toBe(2);
    expect(score([{ id: "a", type: "pin", ts: NOW }], "a", NOW)).toBe(0);
  });
});

describe("createPersonalizer", () => {
  it("recent use beats older, heavier use (decay ordering); ties keep registry order", async () => {
    const p = make();
    for (let i = 0; i < 4; i++) p.record({ id: "old", type: "interact", ts: NOW - 35 * DAY }); // 4·3·0.5^5 = 0.375
    p.record({ id: "new", type: "view", ts: NOW - DAY }); // ≈ 0.91
    expect(await p.rank(["x", "old", "new", "y"])).toEqual(["new", "old", "x", "y"]);
  });

  it("persists across instances on the same IndexedDB", async () => {
    const idb = new IDBFactory();
    const a = make({ idb });
    a.record({ id: "b", type: "interact", ts: NOW });
    await a.flush();
    const b = make({ idb });
    expect(await b.rank(["a", "b"])).toEqual(["b", "a"]);
  });

  it("disabled: records nothing and returns registry order; the switch persists", async () => {
    const flags = mem();
    const p = make({ flags });
    p.record({ id: "b", type: "interact", ts: NOW });
    p.setEnabled(false);
    expect(await p.rank(["a", "b"])).toEqual(["a", "b"]);
    p.record({ id: "a", type: "interact", ts: NOW });
    p.setEnabled(true);
    expect(await p.rank(["a", "b"])).toEqual(["b", "a"]);
    p.setEnabled(false);
    expect(make({ flags }).isEnabled()).toBe(false);
  });

  it("caps stored events, dropping the oldest, in memory and in IndexedDB", async () => {
    const idb = new IDBFactory();
    const p = make({ idb, cap: 5 });
    for (let i = 0; i < 8; i++) p.record({ id: `e${i}`, type: "view", ts: NOW - (8 - i) * 1000 });
    await p.flush();
    const kept = JSON.parse(p.exportJson()).map((e: any) => e.id);
    expect(kept).toEqual(["e3", "e4", "e5", "e6", "e7"]);
    const reopened = make({ idb, cap: 5 });
    await reopened.ready;
    expect(JSON.parse(reopened.exportJson()).map((e: any) => e.id)).toEqual(kept);
  });

  it("clear() forgets everything, including in IndexedDB", async () => {
    const idb = new IDBFactory();
    const p = make({ idb });
    p.record({ id: "b", type: "interact", ts: NOW });
    await p.clear();
    expect(await p.rank(["a", "b"])).toEqual(["a", "b"]);
    const again = make({ idb });
    await again.ready;
    expect(again.exportJson()).toBe("[]");
  });

  it("works without IndexedDB", async () => {
    const p = make({ idb: null });
    p.record({ id: "b", type: "view", ts: NOW });
    expect(await p.rank(["a", "b"])).toEqual(["b", "a"]);
  });

  it("plugs into Morph: show_* compose events feed the ranking", async () => {
    const p = make();
    const m = createMorph();
    const obj = { type: "object" as const, properties: {}, additionalProperties: false as const };
    for (const id of ["a", "b"]) m.register({ id, title: id, description: id, layer: "personal", propsSchema: obj, render: () => null });
    m.setRankProvider(p);
    m.toSiteActions().find(x => x.name === "show_b")!.execute({});
    expect(await m.rank(["a", "b"])).toEqual(["b", "a"]);
  });
});

describe("demoHistory", () => {
  it("is deterministic, in the past, and two profiles rank differently", async () => {
    const owner = demoHistory({ expense_summary: 6, gst_summary: 4, invoice_list: 1, vendor_list: 1 }, { now: NOW });
    const accountant = demoHistory({ expense_summary: 1, gst_summary: 1, invoice_list: 6, vendor_list: 4 }, { now: NOW });
    expect(demoHistory({ a: 1 }, { now: NOW })).toEqual(demoHistory({ a: 1 }, { now: NOW }));
    expect(owner.every(e => e.ts < NOW && e.ts >= NOW - 21 * DAY)).toBe(true);
    const ids = ["invoice_list", "vendor_list", "expense_summary", "gst_summary"];
    const p1 = make(); await p1.seed(owner);
    const p2 = make(); await p2.seed(accountant);
    expect((await p1.rank(ids)).slice(0, 2)).toEqual(["expense_summary", "gst_summary"]);
    expect((await p2.rank(ids)).slice(0, 2)).toEqual(["invoice_list", "vendor_list"]);
  });
});
