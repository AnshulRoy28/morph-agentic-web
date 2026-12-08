import { useEffect, useState } from "react";
import { ROUTES } from "./pages";

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "") || "dashboard";
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => setPath(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return path;
}

/** Dev-only (?clicks=1): counts physical clicks for the before/after metric. A dropdown choice counts 2 (open + pick). */
function ClickCounter() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest("a, button, select, input, textarea, [role=tab]") && !t.closest("[data-click-counter]")) setCount(c => c + 1);
    };
    const change = (e: Event) => { if ((e.target as Element)?.tagName === "SELECT") setCount(c => c + 1); };
    document.addEventListener("click", click, true);
    document.addEventListener("change", change, true);
    return () => { document.removeEventListener("click", click, true); document.removeEventListener("change", change, true); };
  }, []);
  return (
    <div data-click-counter className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
      <span aria-live="polite">Clicks: <strong data-testid="click-count">{count}</strong></span>
      <button className="rounded-full bg-white/20 px-2 text-xs" onClick={() => setCount(0)}>reset</button>
    </div>
  );
}

export function App() {
  const path = useHashRoute();
  const route = ROUTES.find(r => r.path === path) ?? ROUTES[0];
  const showClicks = new URLSearchParams(window.location.search).get("clicks") === "1";
  useEffect(() => { document.title = `${route.label} · Ledgerly`; }, [route]);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <a href="#/dashboard" className="text-lg font-bold text-indigo-700">Ledgerly</a>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span>Sharma Traders (demo)</span>
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">ST</span>
        </div>
      </header>
      <div className="flex">
        <nav aria-label="Main" className="w-48 shrink-0 border-r border-slate-200 bg-white p-3">
          <ul className="space-y-1">
            {ROUTES.map(r => (
              <li key={r.path}>
                <a href={`#/${r.path}`} aria-current={r === route ? "page" : undefined}
                  className={`block rounded px-3 py-2 text-sm ${r === route ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`}>{r.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1 p-6"><route.Page /></main>
      </div>
      {showClicks && <ClickCounter />}
    </div>
  );
}
