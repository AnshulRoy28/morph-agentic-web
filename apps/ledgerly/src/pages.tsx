// The classic multi-page site: every feature reachable by navigation. This is the "before"
// that Morph improves on, so it deliberately spreads related things across pages.
import { useState, type FormEvent, type ReactNode } from "react";
import { store, CATEGORIES, REPORT_KINDS, type Category, type InvoiceStatus, type ReportKind } from "./store";
import * as F from "./components/features";
import { Card, Refused, Select, button, cap, ghost, inr, monthLabel, quarterLabel } from "./components/ui";
import { MorphWorkspace } from "@morph/sdk/react";
import { DEMO_PROFILES, layoutPrefs, loadDemoProfile, usage } from "./morph/registry";

const months = store.months();
const quarters = store.quarters();
const monthOptions = [...months].reverse().map(m => ({ value: m, label: monthLabel(m) }));
const quarterOptions = [...quarters].reverse().map(q => ({ value: q, label: quarterLabel(q) }));

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
      {children}
    </div>
  );
}

/** The adaptive dashboard: fixed notice, what the assistant composed, then the personal grid. */
function Dashboard() {
  return (
    <Page title="Dashboard">
      <MorphWorkspace
        fixed={<div role="note" className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
          New: e-invoicing (IRN) support is coming soon. Your GST filings stay where they are under Tax / GST.
        </div>}
        emptyHint={<p className="morph-note">Ask Ledgerly for what you need and it appears here.</p>}
      />
    </Page>
  );
}

/** Personalization controls: the user can see, reset and turn off what Morph learns. */
function Personalization() {
  const [on, setOn] = useState(usage.isEnabled());
  const [msg, setMsg] = useState("");
  const run = (text: string, task: () => Promise<void> | void) => async () => { await task(); setMsg(text); };
  return (
    <Card title="Personalized dashboard">
      <p className="mb-3 text-sm text-slate-600">Ledgerly orders your dashboard by which panels you use. Usage stays in this browser.</p>
      <div className="flex flex-wrap gap-2">
        <button className={ghost} onClick={run(on ? "Personalization is off." : "Personalization is on.", () => { usage.setEnabled(!on); setOn(!on); })}>
          {on ? "Turn off personalization" : "Turn on personalization"}</button>
        <button className={ghost} onClick={run("Usage data cleared. Reload to see the default order.", () => usage.clear())}>Clear my usage data</button>
        <button className={ghost} onClick={run("Layout reset.", () => layoutPrefs.reset())}>Reset layout</button>
      </div>
      <p className="mt-3 text-xs text-slate-500">Demo profiles (replace usage data, then reload):</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {(Object.keys(DEMO_PROFILES) as (keyof typeof DEMO_PROFILES)[]).map(p => (
          <button key={p} className={ghost} onClick={run(`Loaded the ${p} profile. Reload to see it.`, () => loadDemoProfile(p))}>{cap(p)}</button>
        ))}
      </div>
      {msg && <p role="status" className="mt-2 text-sm text-emerald-700">{msg}</p>}
    </Card>
  );
}

function Expenses() {
  const [month, setMonth] = useState(store.currentMonth);
  const [category, setCategory] = useState<Category | "all">("all");
  return (
    <Page title="Expenses">
      <div className="flex flex-wrap gap-4">
        <Select label="Month" value={month} options={monthOptions} onChange={setMonth} />
        <Select label="Category" value={category} options={[{ value: "all" as const, label: "All categories" }, ...CATEGORIES.map(c => ({ value: c, label: cap(c) }))]} onChange={setCategory} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2"><F.ExpenseTable month={month} category={category === "all" ? undefined : category} /></div>
        <F.CategoryBreakdownChart month={month} />
      </div>
    </Page>
  );
}

function Invoices() {
  const [tab, setTab] = useState<InvoiceStatus | "all">("all");
  const [creating, setCreating] = useState(false);
  return (
    <Page title="Invoices">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Invoice status" className="flex gap-1">
          {(["all", "unpaid", "overdue", "paid"] as const).map(t => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`rounded px-3 py-1.5 text-sm ${tab === t ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{cap(t)}</button>
          ))}
        </div>
        <button className={creating ? ghost : button} onClick={() => setCreating(c => !c)}>{creating ? "Close form" : "New invoice"}</button>
      </div>
      {creating && <F.InvoiceForm />}
      <F.InvoiceList status={tab === "all" ? undefined : tab} />
    </Page>
  );
}

function Tax() {
  const [quarter, setQuarter] = useState(quarters.at(-1)!);
  return (
    <Page title="Tax / GST">
      <Select label="Quarter" value={quarter} options={quarterOptions} onChange={setQuarter} />
      <div className="grid gap-4 md:grid-cols-2">
        <F.GstSummaryCard quarter={quarter} />
        <Card title="File return">
          <p className="mb-3 text-sm text-slate-600">Download the summary and file it on the GST portal, or share it with your CA.</p>
          <F.ReportDownloadButton kind="gst" period={quarter} />
        </Card>
      </div>
    </Page>
  );
}

function Vendors() {
  return <Page title="Vendors"><F.VendorList /></Page>;
}

function Reports() {
  // Defaults to the two most recent complete months, as accounting reports usually do.
  const [a, setA] = useState(months.at(-2)!);
  const [b, setB] = useState(months.at(-3)!);
  const [kind, setKind] = useState<ReportKind>("expenses");
  const [period, setPeriod] = useState(months.at(-2)!);
  const periods = kind === "gst" ? quarterOptions : monthOptions;
  const validPeriod = periods.some(p => p.value === period) ? period : periods[0].value;
  return (
    <Page title="Reports">
      <Card title="Compare months">
        <div className="mb-3 flex flex-wrap gap-4">
          <Select label="Month" value={a} options={monthOptions} onChange={setA} />
          <Select label="against" value={b} options={monthOptions} onChange={setB} />
        </div>
        <F.MonthComparisonCard a={a} b={b} />
      </Card>
      <Card title="Export">
        <div className="mb-3 flex flex-wrap gap-4">
          <Select label="Report" value={kind} options={REPORT_KINDS.map(k => ({ value: k, label: k === "gst" ? "GST" : cap(k) }))} onChange={setKind} />
          <Select label="Period" value={validPeriod} options={periods} onChange={setPeriod} />
        </div>
        <F.ReportDownloadButton kind={kind} period={validPeriod} />
      </Card>
    </Page>
  );
}

function BudgetForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = store.setBudget(f.get("category") as Category, Number(f.get("amount")));
    setMsg(r.ok ? { ok: true, text: `${cap(r.category)} budget set to ${inr(r.budget)}.` } : { ok: false, text: r.reason });
  };
  return (
    <Card title="Change a budget">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3" noValidate>
        <label className="text-sm">Category
          <select name="category" className="mt-1 block rounded border border-slate-300 px-2 py-1">{CATEGORIES.map(c => <option key={c} value={c}>{cap(c)}</option>)}</select>
        </label>
        <label className="text-sm">Monthly amount (₹)<input name="amount" type="number" min={0} step={1} className="mt-1 block rounded border border-slate-300 px-2 py-1" /></label>
        <button className={button}>Save budget</button>
      </form>
      {msg && (msg.ok ? <p role="status" className="mt-2 text-sm text-emerald-700">{msg.text}</p> : <div className="mt-2"><Refused reason={msg.text} /></div>)}
    </Card>
  );
}

function Settings() {
  return (
    <Page title="Settings">
      <Card title="Business profile">
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-slate-500">Business</dt><dd>Sharma Traders (demo)</dd>
          <dt className="text-slate-500">GSTIN</dt><dd className="font-mono text-xs">27AAACS0000A1Z5</dd>
          <dt className="text-slate-500">Financial year</dt><dd>April – March</dd>
        </dl>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <F.BudgetTracker />
        <BudgetForm />
      </div>
      <Personalization />
    </Page>
  );
}

export const ROUTES = [
  { path: "dashboard", label: "Dashboard", Page: Dashboard },
  { path: "expenses", label: "Expenses", Page: Expenses },
  { path: "invoices", label: "Invoices", Page: Invoices },
  { path: "tax", label: "Tax / GST", Page: Tax },
  { path: "vendors", label: "Vendors", Page: Vendors },
  { path: "reports", label: "Reports", Page: Reports },
  { path: "settings", label: "Settings", Page: Settings },
] as const;
