import { describe, expect, it } from "vitest";
import { createStore, quarterOf, quarterMonths } from "../src/store";

const TODAY = "2026-12-08";
const fresh = () => createStore(TODAY);

describe("seed", () => {
  it("covers 12 months ending today, nothing in the future, and is deterministic", () => {
    const s = fresh();
    expect(s.months()).toHaveLength(12);
    expect(s.months().at(-1)).toBe("2026-12");
    const all = s.getExpenses({ from: "2000-01-01", to: "2099-12-31" });
    expect(all.ok && all.expenses.every(e => e.date <= TODAY)).toBe(true);
    expect(JSON.stringify(fresh().listInvoices())).toBe(JSON.stringify(s.listInvoices()));
  });

  it("travel is over budget this month (demo intent 3)", () => {
    const b = fresh().getBudgets();
    expect(b.ok && b.budgets.find(x => x.category === "travel")!.over).toBe(true);
  });

  it("has unpaid invoices (demo intent 2)", () => {
    const l = fresh().listInvoices({ status: "unpaid" });
    expect(l.ok && l.invoices.length).toBeGreaterThan(0);
  });
});

describe("quarters", () => {
  it("maps months to Indian FY quarters and back", () => {
    expect(quarterOf("2026-04")).toBe("2026-27-Q1");
    expect(quarterOf("2026-12")).toBe("2026-27-Q3");
    expect(quarterOf("2027-03")).toBe("2026-27-Q4");
    expect(quarterMonths("2026-27-Q4")).toEqual(["2027-01", "2027-02", "2027-03"]);
    expect(quarterMonths("bad")).toEqual([]);
  });

  it("GST summary: net = output − ITC, never negative, due the 22nd after quarter end", () => {
    const g = fresh().getGstSummary({ quarter: "2026-27-Q3" });
    if (!g.ok) throw new Error(g.reason);
    expect(g.netPayable).toBe(Math.max(0, g.outputTax - g.inputTaxCredit));
    expect(g.dueDate).toBe("2027-01-22");
    expect(g.partial).toBe(true);
    expect(fresh().getGstSummary({ quarter: "2030-31-Q1" })).toMatchObject({ ok: false, field: "quarter" });
  });
});

describe("reads", () => {
  it("compareMonths: changePct is (a − b) / b", () => {
    const s = fresh();
    const c = s.compareMonths({ a: "2026-11", b: "2026-10" });
    if (!c.ok) throw new Error(c.reason);
    const a = s.summarizeExpenses({ month: "2026-11" });
    const b = s.summarizeExpenses({ month: "2026-10" });
    if (!a.ok || !b.ok) throw new Error();
    expect(c.difference).toBe(a.total - b.total);
    expect(c.changePct).toBeCloseTo(((a.total - b.total) / b.total) * 100, 1);
    expect(s.compareMonths({ a: "1999-01", b: "2026-10" })).toMatchObject({ ok: false, field: "a" });
    expect(s.compareMonths({ a: "2026-11", b: "nope" })).toMatchObject({ ok: false, field: "b" });
  });

  it("summary category amounts add up to the total", () => {
    const m = fresh().summarizeExpenses({ month: "2026-11" });
    if (!m.ok) throw new Error();
    expect(m.byCategory.reduce((s, c) => s + c.amount, 0)).toBe(m.total);
  });

  it("getExpenses refuses bad ranges and categories", () => {
    const s = fresh();
    expect(s.getExpenses({ from: "2026-13-01", to: "2026-12-31" })).toMatchObject({ ok: false, field: "from" });
    expect(s.getExpenses({ from: "2026-12-31", to: "2026-12-01" })).toMatchObject({ ok: false, field: "from" });
    expect(s.getExpenses({ from: "2026-12-01", to: "2026-12-31", category: "yachts" as any })).toMatchObject({ ok: false, field: "category" });
    const t = s.getExpenses({ from: "2026-12-01", to: "2026-12-31", category: "travel" });
    expect(t.ok && t.expenses.every(e => e.category === "travel")).toBe(true);
  });

  it("unpaid includes overdue", () => {
    const s = fresh();
    const unpaid = s.listInvoices({ status: "unpaid" });
    const overdue = s.listInvoices({ status: "overdue" });
    if (!unpaid.ok || !overdue.ok) throw new Error();
    for (const o of overdue.invoices) expect(unpaid.invoices.map(i => i.id)).toContain(o.id);
  });

  it("exportReport builds rows and refuses unknown periods", () => {
    const s = fresh();
    expect(s.exportReport({ kind: "expenses", period: "2026-11" })).toMatchObject({ ok: true, filename: "ledgerly-expenses-2026-11.csv" });
    expect(s.exportReport({ kind: "gst", period: "2026-27-Q3" })).toMatchObject({ ok: true, rows: 1 });
    expect(s.exportReport({ kind: "invoices", period: "2020-01" })).toMatchObject({ ok: false, field: "period" });
  });
});

describe("writes", () => {
  it("markInvoicePaid checks version, id and paid state, and notifies", () => {
    const s = fresh();
    let calls = 0;
    s.subscribe(() => calls++);
    const target = (s.listInvoices({ status: "unpaid" }) as any).invoices[0];
    expect(s.markInvoicePaid(target.id, 99)).toMatchObject({ ok: false, field: "expectedVersion" });
    expect(s.markInvoicePaid("nope", 0)).toMatchObject({ ok: false, field: "id" });
    expect(calls).toBe(0);
    const done = s.markInvoicePaid(target.id, 0);
    expect(done).toMatchObject({ ok: true, version: 1, invoice: { status: "paid" } });
    expect(calls).toBe(1);
    expect(s.markInvoicePaid(target.id, 1)).toMatchObject({ ok: false, field: "id" });
  });

  it("createInvoice validates every field and changes nothing on refusal", () => {
    const s = fresh();
    const good = { customer: "Acme", amount: 50000, gstRate: 18, dueDate: "2027-01-07" };
    expect(s.createInvoice({ ...good, customer: " " })).toMatchObject({ ok: false, field: "customer" });
    expect(s.createInvoice({ ...good, amount: 10.5 })).toMatchObject({ ok: false, field: "amount" });
    expect(s.createInvoice({ ...good, gstRate: 17 })).toMatchObject({ ok: false, field: "gstRate" });
    expect(s.createInvoice({ ...good, dueDate: "2026-12-01" })).toMatchObject({ ok: false, field: "dueDate" });
    expect(s.getVersion()).toBe(0);
    const r = s.createInvoice(good);
    expect(r).toMatchObject({ ok: true, version: 1, invoice: { customer: "Acme", gst: 9000, total: 59000, status: "unpaid" } });
  });

  it("setBudget validates and updates the tracker", () => {
    const s = fresh();
    expect(s.setBudget("travel", -1)).toMatchObject({ ok: false, field: "amount" });
    expect(s.setBudget("yachts" as any, 1)).toMatchObject({ ok: false, field: "category" });
    expect(s.setBudget("travel", 100000)).toMatchObject({ ok: true, version: 1 });
    const b = s.getBudgets();
    expect(b.ok && b.budgets.find(x => x.category === "travel")).toMatchObject({ budget: 100000, over: false });
  });
});
