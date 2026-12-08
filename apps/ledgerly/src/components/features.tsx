// Ledgerly's feature components. Props-driven, data from the store only, so Morph (S5) can
// render any of them anywhere with props chosen by the agent.
import { useState, type FormEvent } from "react";
import { store, GST_RATES, type Category, type InvoiceStatus, type ReportKind } from "../store";
import { Card, Refused, button, cap, ghost, inr, monthLabel, quarterLabel, useStoreVersion } from "./ui";

const CATEGORY_COLORS: Record<Category, string> = {
  rent: "bg-indigo-500", salaries: "bg-sky-500", travel: "bg-amber-500", food: "bg-rose-400",
  software: "bg-violet-500", utilities: "bg-teal-500", marketing: "bg-pink-500", office: "bg-slate-400",
};
const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

export function ExpenseSummaryCard({ month }: { month: string }) {
  useStoreVersion();
  const s = store.summarizeExpenses({ month });
  return (
    <Card title={`Expenses · ${monthLabel(month)}`}>
      {!s.ok ? <Refused reason={s.reason} /> : (
        <>
          <p className="text-3xl font-semibold text-slate-900">{inr(s.total)}</p>
          <p className="mt-1 text-sm text-slate-500">{s.count} expenses{s.partial ? " so far this month" : ""} · top: {cap(s.byCategory[0]?.category ?? "—")}</p>
        </>
      )}
    </Card>
  );
}

export function ExpenseTable({ month, category }: { month: string; category?: Category }) {
  useStoreVersion();
  const r = store.getExpenses({ from: `${month}-01`, to: monthEnd(month), category });
  return (
    <Card title={`Expenses${category ? ` · ${cap(category)}` : ""} · ${monthLabel(month)}`}>
      {!r.ok ? <Refused reason={r.reason} /> : (
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
              <tr><th className="py-1">Date</th><th>Category</th><th>Vendor</th><th>Note</th><th className="text-right">Amount</th></tr>
            </thead>
            <tbody>
              {r.expenses.map(e => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="py-1 text-slate-500">{e.date}</td><td>{cap(e.category)}</td><td>{store.vendorName(e.vendorId)}</td>
                  <td className="text-slate-600">{e.note}</td><td className="text-right tabular-nums">{inr(e.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-slate-300 font-semibold"><td className="py-1" colSpan={4}>Total ({r.expenses.length})</td><td className="text-right tabular-nums">{inr(r.total)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}

export function CategoryBreakdownChart({ month }: { month: string }) {
  useStoreVersion();
  const s = store.summarizeExpenses({ month });
  return (
    <Card title={`Where the money went · ${monthLabel(month)}`}>
      {!s.ok ? <Refused reason={s.reason} /> : (
        <ul className="space-y-2">
          {s.byCategory.map(c => (
            <li key={c.category} className="text-sm">
              <div className="flex justify-between"><span>{cap(c.category)}</span><span className="tabular-nums text-slate-600">{inr(c.amount)} · {c.share}%</span></div>
              <div className="mt-1 h-2 rounded bg-slate-100" aria-hidden="true"><div className={`h-2 rounded ${CATEGORY_COLORS[c.category]}`} style={{ width: `${c.share}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function MonthComparisonCard({ a, b }: { a: string; b: string }) {
  useStoreVersion();
  const c = store.compareMonths({ a, b });
  return (
    <Card title="Month comparison">
      {!c.ok ? <Refused reason={c.reason} /> : (
        <div className="grid grid-cols-3 items-end gap-4">
          <div><p className="text-xs text-slate-500">{monthLabel(a)}{c.a.partial ? " (so far)" : ""}</p><p className="text-xl font-semibold">{inr(c.a.total)}</p></div>
          <div><p className="text-xs text-slate-500">{monthLabel(b)}{c.b.partial ? " (so far)" : ""}</p><p className="text-xl font-semibold">{inr(c.b.total)}</p></div>
          <div>
            <p className="text-xs text-slate-500">Change</p>
            <p className={`text-xl font-semibold ${c.difference > 0 ? "text-rose-600" : "text-emerald-600"}`}>
              {c.difference > 0 ? "▲" : "▼"} {Math.abs(c.changePct)}%
            </p>
            <p className="text-xs text-slate-500">{c.difference > 0 ? "more" : "less"} by {inr(Math.abs(c.difference))}</p>
          </div>
        </div>
      )}
    </Card>
  );
}

const STATUS_STYLE: Record<InvoiceStatus, string> = { paid: "bg-emerald-100 text-emerald-800", unpaid: "bg-amber-100 text-amber-800", overdue: "bg-rose-100 text-rose-800" };

export function InvoiceList({ status }: { status?: InvoiceStatus }) {
  useStoreVersion();
  const [error, setError] = useState<string | null>(null);
  const r = store.listInvoices({ status });
  if (!r.ok) return <Card title="Invoices"><Refused reason={r.reason} /></Card>;
  const pay = (id: string) => {
    const res = store.markInvoicePaid(id, store.getVersion());
    setError(res.ok ? null : res.reason);
  };
  return (
    <Card title={`Invoices${status ? ` · ${cap(status)}` : ""}`} actions={<span className="text-sm text-slate-500">Outstanding {inr(r.outstanding)}</span>}>
      {error && <Refused reason={error} />}
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
            <tr><th className="py-1">Number</th><th>Customer</th><th>Due</th><th className="text-right">Total</th><th className="pl-4">Status</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {r.invoices.map(i => (
              <tr key={i.id} className="border-t border-slate-100">
                <td className="py-1 font-mono text-xs">{i.number}</td><td>{i.customer}</td><td className="text-slate-500">{i.dueDate}</td>
                <td className="text-right tabular-nums">{inr(i.total)}</td>
                <td className="pl-4"><span className={`rounded px-1.5 py-0.5 text-xs ${STATUS_STYLE[i.status]}`}>{cap(i.status)}</span></td>
                <td className="text-right">{!i.paid && <button className={ghost} onClick={() => pay(i.id)} aria-label={`Mark ${i.number} paid`}>Mark paid</button>}</td>
              </tr>
            ))}
            {!r.invoices.length && <tr><td colSpan={6} className="py-4 text-center text-slate-500">No invoices.</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function InvoiceForm() {
  const [error, setError] = useState<{ reason: string; field?: string } | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const res = store.createInvoice({ customer: String(f.get("customer")), amount: Number(f.get("amount")), gstRate: Number(f.get("gstRate")), dueDate: String(f.get("dueDate")) });
    if (!res.ok) { setError(res); return; }
    setError(null);
    setCreated(res.invoice.number);
    e.currentTarget.reset();
  };
  const field = "mt-1 w-full rounded border border-slate-300 px-2 py-1";
  return (
    <Card title="New invoice">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <label className="text-sm">Customer<input name="customer" className={field} aria-invalid={error?.field === "customer"} /></label>
        <label className="text-sm">Amount before GST (₹)<input name="amount" type="number" min={1} step={1} className={field} aria-invalid={error?.field === "amount"} /></label>
        <label className="text-sm">GST rate
          <select name="gstRate" defaultValue="18" className={field}>{GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}</select>
        </label>
        <label className="text-sm">Due date<input name="dueDate" type="date" className={field} aria-invalid={error?.field === "dueDate"} /></label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className={button}>Create invoice</button>
          {error && <Refused reason={error.reason} />}
          {created && !error && <p role="status" className="text-sm text-emerald-700">Created {created}.</p>}
        </div>
      </form>
    </Card>
  );
}

export function GstSummaryCard({ quarter }: { quarter: string }) {
  useStoreVersion();
  const g = store.getGstSummary({ quarter });
  return (
    <Card title={`GST · ${quarterLabel(quarter)}`}>
      {!g.ok ? <Refused reason={g.reason} /> : (
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-slate-500">Output tax ({g.invoicesIssued} invoices)</dt><dd className="text-right tabular-nums">{inr(g.outputTax)}</dd>
          <dt className="text-slate-500">Input tax credit</dt><dd className="text-right tabular-nums">− {inr(g.inputTaxCredit)}</dd>
          <dt className="font-semibold">Net GST payable</dt><dd className="text-right text-lg font-semibold tabular-nums">{inr(g.netPayable)}</dd>
          <dt className="text-slate-500">Due by</dt><dd className="text-right">{g.dueDate}{g.partial ? " · quarter in progress" : ""}</dd>
        </dl>
      )}
    </Card>
  );
}

export function VendorList() {
  useStoreVersion();
  const { vendors } = store.listVendors();
  return (
    <Card title="Vendors">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-500"><tr><th className="py-1">Vendor</th><th>GSTIN</th><th>Category</th><th>Last paid</th><th className="text-right">Spend (12 mo)</th></tr></thead>
        <tbody>
          {vendors.map(v => (
            <tr key={v.id} className="border-t border-slate-100">
              <td className="py-1">{v.name}</td><td className="font-mono text-xs">{v.gstin}</td><td>{cap(v.category)}</td>
              <td className="text-slate-500">{v.lastPaid ?? "—"}</td><td className="text-right tabular-nums">{inr(v.totalSpend)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function BudgetTracker({ month = store.currentMonth }: { month?: string }) {
  useStoreVersion();
  const b = store.getBudgets({ month });
  return (
    <Card title={`Budgets · ${monthLabel(month)}`}>
      {!b.ok ? <Refused reason={b.reason} /> : (
        <ul className="space-y-2">
          {b.budgets.map(x => {
            const pct = x.budget ? Math.min(100, Math.round((x.spent / x.budget) * 100)) : 100;
            return (
              <li key={x.category} className="text-sm">
                <div className="flex justify-between">
                  <span>{cap(x.category)}{x.over && <span className="ml-2 rounded bg-rose-100 px-1.5 text-xs text-rose-800">Over budget</span>}</span>
                  <span className="tabular-nums text-slate-600">{inr(x.spent)} / {inr(x.budget)}</span>
                </div>
                <div className="mt-1 h-2 rounded bg-slate-100" aria-hidden="true"><div className={`h-2 rounded ${x.over ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function ReportDownloadButton({ kind, period }: { kind: ReportKind; period: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = () => {
    const r = store.exportReport({ kind, period });
    setMsg(r.ok ? { ok: true, text: `Downloaded ${r.filename} (${r.rows} rows).` } : { ok: false, text: r.reason });
  };
  return (
    <div className="flex items-center gap-3">
      <button className={button} onClick={run}>Download {kind} report (CSV)</button>
      {msg && (msg.ok ? <p role="status" className="text-sm text-emerald-700">{msg.text}</p> : <Refused reason={msg.text} />)}
    </div>
  );
}
