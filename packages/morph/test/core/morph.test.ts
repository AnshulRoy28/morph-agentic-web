import { describe, it, expect, vi } from "vitest";
import { createMorph, MAX_WORKSPACE, checkSchema, type ComponentDef } from "../../src/index.js";
// @ts-expect-error vendored plain JS, no types
import * as runtime from "../../../../vendor/agentify-website/runtime/actions.js";

const obj = (properties: Record<string, any> = {}, required?: string[]) =>
  ({ type: "object" as const, properties, additionalProperties: false as const, ...(required ? { required } : {}) });

const comp = (id: string, layer: ComponentDef["layer"] = "personal", propsSchema = obj()): ComponentDef =>
  ({ id, title: id.toUpperCase(), description: `The ${id} panel.`, layer, propsSchema, render: () => null });

function sample() {
  const m = createMorph();
  m.register(comp("header", "fixed"));
  m.register(comp("expense_summary", "personal", obj({ month: { type: "string", enum: ["2026-11", "2026-12"] } }, ["month"])));
  m.register(comp("invoice_list", "ondemand", obj({ status: { type: "string", enum: ["paid", "unpaid"] } })));
  m.registerData({ name: "get_expenses", description: "Read expenses.", effect: "read", inputSchema: obj(), execute: () => ({ ok: true }) });
  m.registerData({ name: "mark_invoice_paid", description: "Mark paid.", effect: "irreversible", inputSchema: obj({ id: { type: "string" } }, ["id"]), execute: () => ({ ok: true }) });
  return m;
}

describe("createMorph", () => {
  it("generates show_* exactly for composable components (invariant 4)", () => {
    const m = sample();
    const shows = m.toSiteActions().map(a => a.name).filter(n => n.startsWith("show_")).sort();
    const composable = m.components().filter(c => c.layer !== "fixed").map(c => `show_${c.id}`).sort();
    expect(shows).toEqual(composable);
    expect(shows).not.toContain("show_header");
  });

  it("agentToolNames() equals the names in toSiteActions()", () => {
    const m = sample();
    expect([...m.agentToolNames()].sort()).toEqual(m.toSiteActions().map(a => a.name).sort());
  });

  it("every definition passes the vendored runtime's checkSchema and registers in its ActionRegistry", () => {
    const m = sample();
    const reg = new runtime.ActionRegistry();
    const scope = { base: "https://ledgerly.example/", network: "ledgerly" };
    for (const def of m.toSiteActions()) {
      runtime.checkSchema(def.inputSchema);
      expect(() => reg.register(scope, def)).not.toThrow();
    }
    expect(reg.catalog(scope)).toHaveLength(m.toSiteActions().length);
  });

  it("UI actions are read; data actions keep their effect; no write exists (invariant 5)", () => {
    const defs = sample().toSiteActions();
    expect(defs.filter(d => !["get_expenses", "mark_invoice_paid"].includes(d.name)).every(d => d.effect === "read")).toBe(true);
    expect(defs.find(d => d.name === "mark_invoice_paid")!.effect).toBe("irreversible");
    expect(defs.some(d => d.effect === "write")).toBe(false);
  });

  it("rejects schemas outside the runtime subset at register time", () => {
    const m = createMorph();
    expect(() => m.register(comp("a", "personal", { type: "object", properties: { m: { type: "string", pattern: "x" } } } as any))).toThrow(/pattern/);
    expect(() => m.register(comp("b", "personal", { type: "object", properties: {}, oneOf: [] } as any))).toThrow(/oneOf/);
    expect(() => m.register(comp("c", "personal", { type: "string" } as any))).toThrow(/object/);
    expect(() => m.register(comp("d", "personal", { type: "object", properties: {}, additionalProperties: true } as any))).toThrow();
  });

  it("rejects duplicate ids, bad ids, write effects and reserved names", () => {
    const m = sample();
    expect(() => m.register(comp("invoice_list"))).toThrow(/Duplicate/);
    expect(() => m.register(comp("Bad-Id"))).toThrow(/snake_case/);
    expect(() => m.registerData({ name: "set_budget", description: "x", effect: "write", inputSchema: obj(), execute: () => 1 })).toThrow(/irreversible/);
    expect(() => m.registerData({ name: "clear_workspace", description: "x", effect: "read", inputSchema: obj(), execute: () => 1 })).toThrow(/reserved/);
    expect(() => m.registerData({ name: "show_anything", description: "x", effect: "read", inputSchema: obj(), execute: () => 1 })).toThrow(/reserved/);
  });

  it("show_* composes, notifies listeners, tracks, and drops the oldest past the limit", () => {
    const m = sample();
    const record = vi.fn();
    m.setRankProvider({ rank: async ids => ids, record });
    const seen: string[][] = [];
    const off = m.onCompose(ws => seen.push(ws.map(w => w.id)));
    const show = m.toSiteActions().find(a => a.name === "show_expense_summary")!;
    const first = show.execute({ month: "2026-11" }) as any;
    expect(first).toEqual({ ok: true, shown: "expense_summary", workspace: ["expense_summary"] });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ id: "expense_summary", type: "compose" }));
    for (let i = 0; i < MAX_WORKSPACE; i++) show.execute({ month: "2026-12" });
    expect(m.workspace()).toHaveLength(MAX_WORKSPACE);
    expect(m.workspace().every(w => w.props.month === "2026-12")).toBe(true);
    off();
    show.execute({ month: "2026-11" });
    expect(seen).toHaveLength(1 + MAX_WORKSPACE);
  });

  it("clear_workspace, dismiss and get_workspace", () => {
    const m = sample();
    const by = (n: string) => m.toSiteActions().find(a => a.name === n)!;
    by("show_invoice_list").execute({ status: "unpaid" });
    by("show_expense_summary").execute({ month: "2026-12" });
    m.dismiss(m.workspace()[0].key);
    const ws = by("get_workspace").execute({}) as any;
    expect(ws.workspace).toEqual([{ id: "expense_summary", props: { month: "2026-12" } }]);
    expect(ws.available.map((a: any) => a.id)).toEqual(["expense_summary", "invoice_list"]);
    by("clear_workspace").execute({});
    expect(m.workspace()).toEqual([]);
  });

  it("rank() falls back to registry order without a provider", async () => {
    expect(await createMorph().rank(["b", "a"])).toEqual(["b", "a"]);
  });
});

describe("checkSchema parity with vendored runtime", () => {
  const cases: any[] = [
    obj(), obj({ a: { type: "string", format: "date" } }, ["a"]),
    { type: "object", properties: { a: { type: "string", pattern: "x" } } },
    { type: "object", properties: {}, additionalProperties: true },
    { type: "object" }, { type: "array", items: { type: "integer", minimum: 0 } },
    { type: "string", format: "uri" }, { type: "string", enum: [] }, { type: "null" },
    { type: "object", properties: {}, required: ["missing"] }, { type: "number", "x-ui": 1 },
  ];
  it.each(cases.map((c, i) => [i, c]))("case %i", (_i, schema) => {
    const outcome = (f: (s: any) => void) => { try { f(schema); return "ok"; } catch (e: any) { return e.message; } };
    expect(outcome(checkSchema)).toBe(outcome(runtime.checkSchema));
  });
});
