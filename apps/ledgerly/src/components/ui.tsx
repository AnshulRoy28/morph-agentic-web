import { useSyncExternalStore, type ReactNode } from "react";
import { store } from "../store";

/** Re-render when the store changes, whoever changed it (page or agent). */
export function useStoreVersion() {
  return useSyncExternalStore(store.subscribe, store.getVersion);
}

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const quarterLabel = (q: string) => {
  const [fy, fy2, n] = q.split("-");
  return `FY ${fy}-${fy2} · ${n}`;
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Card({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Refused({ reason }: { reason: string }) {
  return <p role="alert" className="text-sm text-rose-700">{reason}</p>;
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      {label}
      <select className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-800" value={value} onChange={e => onChange(e.target.value as T)}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export const button = "rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";
export const ghost = "rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50";
