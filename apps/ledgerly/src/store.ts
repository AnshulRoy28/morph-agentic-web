// Ledgerly's data and every operation on it. Plain TS, no React: the page and the agent
// runtime's site-actions module must share this one instance (plan Decision 10).
// Operations refuse bad input with {ok:false, reason, field} and change nothing.
// Data is synthetic and seeded, so every run shows the same business.

export const CATEGORIES = ["rent", "salaries", "travel", "food", "software", "utilities", "marketing", "office"] as const;
export type Category = (typeof CATEGORIES)[number];
export const GST_RATES = [0, 5, 12, 18, 28] as const;
export const REPORT_KINDS = ["expenses", "invoices", "gst"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export type InvoiceStatus = "paid" | "unpaid" | "overdue";

export interface Expense { id: string; date: string; category: Category; vendorId: string; amount: number; note: string }
export interface Vendor { id: string; name: string; gstin: string; category: Category }
export interface Invoice { id: string; number: string; customer: string; issueDate: string; dueDate: string; amount: number; gstRate: number; paid: boolean }
export interface InvoiceView extends Invoice { status: InvoiceStatus; gst: number; total: number }
export type Refusal = { ok: false; reason: string; field?: string };

const ITC_CATEGORIES: Category[] = ["software", "utilities", "marketing", "office", "travel"];
const DEFAULT_BUDGETS: Record<Category, number> = { rent: 85000, salaries: 330000, travel: 25000, food: 8000, software: 15000, utilities: 12000, marketing: 40000, office: 10000 };

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const monthKey = (date: string) => date.slice(0, 7);
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const refuse = (reason: string, field?: string): Refusal => ({ ok: false, reason, ...(field ? { field } : {}) });

/** "2026-27-Q3": Indian financial year Apr–Mar, Q1 = Apr–Jun. */
export function quarterOf(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const fyStart = m >= 4 ? y : y - 1;
  const q = Math.floor(((m + 8) % 12) / 3) + 1;
  return `${fyStart}-${pad((fyStart + 1) % 100)}-Q${q}`;
}
export function quarterMonths(quarter: string): string[] {
  const [, fy, q] = /^(\d{4})-\d{2}-Q([1-4])$/.exec(quarter) ?? [];
  if (!fy) return [];
  const start = 4 + (Number(q) - 1) * 3; // 4, 7, 10, 13
  return [0, 1, 2].map(i => {
    const mm = start + i;
    return mm > 12 ? `${Number(fy) + 1}-${pad(mm - 12)}` : `${fy}-${pad(mm)}`;
  });
}

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VENDORS: Vendor[] = [
  ["v1", "Kothari Estates", "rent"], ["v2", "Payroll (staff)", "salaries"], ["v3", "IndiGo Airlines", "travel"],
  ["v4", "Ola Cabs", "travel"], ["v5", "Treebo Hotels", "travel"], ["v6", "Swiggy Corporate", "food"],
  ["v7", "Zoho Corporation", "software"], ["v8", "Amazon Web Services", "software"], ["v9", "Tata Power", "utilities"],
  ["v10", "Airtel Broadband", "utilities"], ["v11", "Google Ads", "marketing"], ["v12", "PrintHub Mumbai", "marketing"],
  ["v13", "Office Basics Co.", "office"],
].map(([id, name, category], i) => ({ id, name, category: category as Category, gstin: `27AAB${"CDEFGHJKLMNPQ"[i]}${String(4100 + i * 37).padStart(4, "0")}R1Z${(i % 9) + 1}` }));

const CUSTOMERS = ["Mehta Textiles", "Rao Engineering", "Greenleaf Foods", "Kapoor & Sons", "Bluewave Logistics", "Sunrise Pharma", "Iyer Consulting"];

function seed(today: string) {
  const r = rng(42);
  const between = (lo: number, hi: number) => Math.round(lo + r() * (hi - lo));
  const [ty, tm, td] = today.split("-").map(Number);
  const expenses: Expense[] = [];
  const invoices: Invoice[] = [];
  let n = 0;
  const add = (y: number, m: number, d: number, category: Category, vendorId: string, amount: number, note: string) => {
    if (y === ty && m === tm && d > td) return; // nothing in the future
    expenses.push({ id: `e${++n}`, date: ymd(y, m, d), category, vendorId, amount, note });
  };
  for (let k = 11; k >= 0; k--) {
    const y = tm - k > 0 ? ty : ty - 1;
    const m = ((tm - k - 1 + 12) % 12) + 1;
    const last = daysIn(y, m);
    add(y, m, 1, "rent", "v1", 85000, "Office rent");
    for (const who of ["Ops", "Sales", "Accounts", "Support"]) add(y, m, last, "salaries", "v2", between(72000, 90000), `Salary — ${who}`);
    for (let i = 0; i < between(3, 5); i++) {
      const v = ["v3", "v4", "v5"][between(0, 2)];
      add(y, m, between(2, last), "travel", v, v === "v4" ? between(400, 1800) : between(3000, 7500), v === "v3" ? "Flight" : v === "v4" ? "Cab" : "Hotel stay");
    }
    for (let i = 0; i < between(4, 7); i++) add(y, m, between(1, last), "food", "v6", between(500, 1800), "Team meal");
    add(y, m, 5, "software", "v7", 4500, "Zoho Books subscription");
    add(y, m, 3, "software", "v8", between(3000, 6500), "AWS hosting");
    add(y, m, 10, "utilities", "v9", between(6000, 9500), "Electricity");
    add(y, m, 7, "utilities", "v10", 2999, "Broadband");
    for (let i = 0; i < between(1, 3); i++) add(y, m, between(1, last), "marketing", i ? "v12" : "v11", between(8000, 20000), i ? "Flyers and banners" : "Search ads");
    for (let i = 0; i < between(2, 4); i++) add(y, m, between(1, last), "office", "v13", between(800, 4000), "Office supplies");
    if (k === 0) { // the demo's over-budget month
      add(y, m, 1, "travel", "v3", 18400, "Flight BOM–BLR (client visit)");
      add(y, m, 1, "travel", "v5", 9800, "Hotel, Bengaluru, 2 nights");
    }
    for (let i = 0; i < between(3, 4); i++) {
      const issue = between(1, Math.min(last, 25));
      if (y === ty && m === tm && issue > td) continue;
      invoices.push({
        id: `i${invoices.length + 1}`, number: "", customer: CUSTOMERS[between(0, CUSTOMERS.length - 1)],
        issueDate: ymd(y, m, issue), dueDate: new Date(Date.UTC(y, m - 1, issue + 30)).toISOString().slice(0, 10),
        amount: between(20, 300) * 1000, gstRate: r() < 0.85 ? 18 : 12, paid: k > 2 ? r() < 0.95 : k > 0 ? r() < 0.5 : false,
      });
    }
  }
  expenses.sort((a, b) => a.date.localeCompare(b.date));
  invoices.forEach((inv, i) => (inv.number = `INV-${inv.issueDate.slice(0, 4)}-${String(i + 1).padStart(3, "0")}`));
  return { expenses, invoices };
}

export function createStore(today: string = new Date().toISOString().slice(0, 10)) {
  const { expenses, invoices } = seed(today);
  const budgets: Record<Category, number> = { ...DEFAULT_BUDGETS };
  const listeners = new Set<() => void>();
  let version = 0;
  const months = [...new Set(expenses.map(e => monthKey(e.date)))].sort();
  const quarters = [...new Set(months.map(quarterOf))];
  const currentMonth = monthKey(today);
  const changed = () => { version++; listeners.forEach(l => l()); };
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
  const inMonth = (month: string) => expenses.filter(e => monthKey(e.date) === month);
  const view = (inv: Invoice): InvoiceView => {
    const gst = Math.round((inv.amount * inv.gstRate) / 100);
    return { ...inv, gst, total: inv.amount + gst, status: inv.paid ? "paid" : inv.dueDate < today ? "overdue" : "unpaid" };
  };

  const api = {
    today,
    currentMonth,
    /** Months with data, oldest first ("YYYY-MM"). */
    months: () => [...months],
    /** FY quarters with data, oldest first ("2026-27-Q3"). */
    quarters: () => [...quarters],
    vendorName: (id: string) => VENDORS.find(v => v.id === id)?.name ?? id,
    getVersion: () => version,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },

    getExpenses({ from, to, category }: { from: string; to: string; category?: Category }) {
      if (!isDate(from)) return refuse("from must be a date YYYY-MM-DD.", "from");
      if (!isDate(to)) return refuse("to must be a date YYYY-MM-DD.", "to");
      if (from > to) return refuse("from must not be after to.", "from");
      if (category !== undefined && !CATEGORIES.includes(category)) return refuse(`Unknown category: ${category}.`, "category");
      const list = expenses.filter(e => e.date >= from && e.date <= to && (!category || e.category === category));
      return { ok: true as const, expenses: list.map(e => ({ ...e })), total: sum(list) };
    },

    summarizeExpenses({ month }: { month: string }) {
      if (!months.includes(month)) return refuse(`No data for month ${month}.`, "month");
      const list = inMonth(month);
      const total = sum(list);
      const byCategory = CATEGORIES.map(category => {
        const amount = sum(list.filter(e => e.category === category));
        return { category, amount, share: total ? Math.round((amount / total) * 1000) / 10 : 0 };
      }).filter(c => c.amount > 0).sort((a, b) => b.amount - a.amount);
      return { ok: true as const, month, total, count: list.length, partial: month === currentMonth, byCategory };
    },

    /** changePct is the change from b to a: (a − b) / b. */
    compareMonths({ a, b }: { a: string; b: string }) {
      const sa = api.summarizeExpenses({ month: a });
      if (!sa.ok) return { ...sa, field: "a" };
      const sb = api.summarizeExpenses({ month: b });
      if (!sb.ok) return { ...sb, field: "b" };
      const difference = sa.total - sb.total;
      const changePct = sb.total ? Math.round((difference / sb.total) * 1000) / 10 : 0;
      return { ok: true as const, a: { month: a, total: sa.total, partial: sa.partial }, b: { month: b, total: sb.total, partial: sb.partial }, difference, changePct };
    },

    /** "unpaid" includes overdue invoices: both are still owed. Newest first. */
    listInvoices({ status }: { status?: InvoiceStatus } = {}) {
      if (status !== undefined && !["paid", "unpaid", "overdue"].includes(status)) return refuse(`Unknown status: ${status}.`, "status");
      const list = invoices.map(view).filter(v => !status || v.status === status || (status === "unpaid" && v.status === "overdue")).reverse();
      return { ok: true as const, invoices: list, outstanding: list.filter(v => !v.paid).reduce((s, v) => s + v.total, 0), version };
    },

    /** Read-only check createInvoice runs first; the confirm dialog shows its result. */
    checkInvoiceDraft(draft: { customer: string; amount: number; gstRate: number; dueDate: string; issueDate?: string }) {
      const customer = typeof draft.customer === "string" ? draft.customer.trim() : "";
      const issueDate = draft.issueDate ?? today;
      if (!customer || customer.length > 80) return refuse("Enter a customer name (up to 80 characters).", "customer");
      if (!Number.isInteger(draft.amount) || draft.amount <= 0 || draft.amount > 100_000_000) return refuse("Amount must be whole rupees between 1 and 10,00,00,000.", "amount");
      if (!(GST_RATES as readonly number[]).includes(draft.gstRate)) return refuse(`GST rate must be one of ${GST_RATES.join(", ")}%.`, "gstRate");
      if (!isDate(issueDate)) return refuse("Issue date must be YYYY-MM-DD.", "issueDate");
      if (!isDate(draft.dueDate) || draft.dueDate < issueDate) return refuse("Due date must be a date on or after the issue date.", "dueDate");
      const gst = Math.round((draft.amount * draft.gstRate) / 100);
      return { ok: true as const, customer, issueDate, dueDate: draft.dueDate, amount: draft.amount, gstRate: draft.gstRate, gst, total: draft.amount + gst };
    },

    createInvoice(draft: { customer: string; amount: number; gstRate: number; dueDate: string; issueDate?: string }) {
      const c = api.checkInvoiceDraft(draft);
      if (!c.ok) return c;
      const invoice: Invoice = { id: `i${invoices.length + 1}`, number: `INV-${c.issueDate.slice(0, 4)}-${String(invoices.length + 1).padStart(3, "0")}`, customer: c.customer, issueDate: c.issueDate, dueDate: c.dueDate, amount: c.amount, gstRate: c.gstRate, paid: false };
      invoices.push(invoice);
      changed();
      return { ok: true as const, invoice: view(invoice), version };
    },

    /** Read-only check markInvoicePaid runs first. */
    checkMarkPaid(id: string, expectedVersion: number) {
      const inv = invoices.find(i => i.id === id);
      if (!inv) return refuse(`No invoice with id ${id}.`, "id");
      if (expectedVersion !== version) return refuse(`The data changed (version ${version}, expected ${expectedVersion}). Read it again.`, "expectedVersion");
      if (inv.paid) return refuse(`${inv.number} is already paid.`, "id");
      return { ok: true as const, invoice: view(inv) };
    },

    markInvoicePaid(id: string, expectedVersion: number) {
      const c = api.checkMarkPaid(id, expectedVersion);
      if (!c.ok) return c;
      invoices.find(i => i.id === id)!.paid = true;
      changed();
      return { ok: true as const, invoice: view(invoices.find(i => i.id === id)!), version };
    },

    getGstSummary({ quarter }: { quarter: string }) {
      if (!quarters.includes(quarter)) return refuse(`No data for quarter ${quarter}.`, "quarter");
      const qm = quarterMonths(quarter);
      const issued = invoices.filter(i => qm.includes(monthKey(i.issueDate))).map(view);
      const outputTax = issued.reduce((s, i) => s + i.gst, 0);
      // ponytail: flat 18% tax-inclusive ITC on eligible categories; real ITC needs per-bill GST lines.
      const inputTaxCredit = Math.round((sum(expenses.filter(e => qm.includes(monthKey(e.date)) && ITC_CATEGORIES.includes(e.category))) * 18) / 118);
      const [ly, lm] = qm[2].split("-").map(Number);
      const dueDate = lm === 12 ? ymd(ly + 1, 1, 22) : ymd(ly, lm + 1, 22);
      return { ok: true as const, quarter, months: qm, invoicesIssued: issued.length, outputTax, inputTaxCredit, netPayable: Math.max(0, outputTax - inputTaxCredit), dueDate, partial: qm.includes(currentMonth) };
    },

    listVendors() {
      return {
        ok: true as const,
        vendors: VENDORS.map(v => {
          const paid = expenses.filter(e => e.vendorId === v.id);
          return { ...v, totalSpend: sum(paid), lastPaid: paid.at(-1)?.date ?? null };
        }),
      };
    },

    getBudgets({ month = currentMonth }: { month?: string } = {}) {
      if (!months.includes(month)) return refuse(`No data for month ${month}.`, "month");
      const list = inMonth(month);
      return {
        ok: true as const, month, version,
        budgets: CATEGORIES.map(category => {
          const spent = sum(list.filter(e => e.category === category));
          return { category, budget: budgets[category], spent, remaining: budgets[category] - spent, over: spent > budgets[category] };
        }),
      };
    },

    /** Read-only check setBudget runs first. */
    checkBudget(category: Category, amount: number) {
      if (!CATEGORIES.includes(category)) return refuse(`Unknown category: ${category}.`, "category");
      if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) return refuse("Budget must be whole rupees between 0 and 10,00,00,000.", "amount");
      return { ok: true as const, category, current: budgets[category], amount };
    },

    setBudget(category: Category, amount: number) {
      const c = api.checkBudget(category, amount);
      if (!c.ok) return c;
      budgets[category] = amount;
      changed();
      return { ok: true as const, category, budget: amount, version };
    },

    /** Builds the CSV and, in a browser, downloads it. */
    exportReport({ kind, period }: { kind: ReportKind; period: string }) {
      let rows: (string | number)[][];
      if (kind === "expenses") {
        if (!months.includes(period)) return refuse(`No data for month ${period}.`, "period");
        rows = [["date", "category", "vendor", "note", "amount_inr"], ...inMonth(period).map(e => [e.date, e.category, api.vendorName(e.vendorId), e.note, e.amount])];
      } else if (kind === "invoices") {
        if (!months.includes(period)) return refuse(`No data for month ${period}.`, "period");
        rows = [["number", "customer", "issue_date", "due_date", "amount_inr", "gst_inr", "status"], ...invoices.filter(i => monthKey(i.issueDate) === period).map(view).map(i => [i.number, i.customer, i.issueDate, i.dueDate, i.amount, i.gst, i.status])];
      } else if (kind === "gst") {
        const g = api.getGstSummary({ quarter: period });
        if (!g.ok) return { ...g, field: "period" };
        rows = [["quarter", "invoices_issued", "output_tax_inr", "input_tax_credit_inr", "net_payable_inr", "due_date"], [g.quarter, g.invoicesIssued, g.outputTax, g.inputTaxCredit, g.netPayable, g.dueDate]];
      } else return refuse(`Unknown report kind: ${kind}.`, "kind");
      const csv = rows.map(r => r.map(c => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n");
      const filename = `ledgerly-${kind}-${period}.csv`;
      if (typeof document !== "undefined") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
      }
      return { ok: true as const, filename, rows: rows.length - 1 };
    },
  };
  return api;
}

export type Store = ReturnType<typeof createStore>;
export const store = createStore();
