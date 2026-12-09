import { memo, useEffect, useState } from "react";
import { MorphProvider } from "@morph/sdk/react";
import { ROUTES } from "./pages";
import { layoutPrefs, morph } from "./morph/registry";
import { AssistantMount } from "./morph/site";

/**
 * The assistant mount from templates/assistant-section.html. Memoized with no props so React
 * never re-renders it: the runtime owns everything inside #agent-app.
 */
const Assistant = memo(function Assistant() {
  useEffect(() => { void AssistantMount.start(); }, []);
  return (
    <section id="assistant" className="assistant" aria-labelledby="assistant-heading">
      <h2 id="assistant-heading" className="text-base font-semibold text-slate-900">Ask Ledgerly</h2>
      <p className="mt-1 text-sm text-slate-600">Say what you need; the right panels appear on your dashboard.</p>
      <p className="mt-1 text-xs text-slate-500">Your messages and this page's data go to the AI provider you choose in the settings below. You confirm anything that changes your books before it happens.</p>
      <p id="assistant-status" role="status" className="mt-2 text-xs text-slate-500">Connecting the assistant… If this message stays, the assistant could not load. You can still use the page directly.</p>
      <div id="agent-app">
        <div data-ns-slot="header"></div>
        <div className="assistant-panels">
          <div data-ns-slot="chat"></div>
          <div data-ns-slot="agents"></div>
        </div>
        <div data-ns-slot="settings"></div>
      </div>
    </section>
  );
});

/** When the assistant shows a new panel, bring the user to the dashboard where it appears. */
function useFollowCompose() {
  useEffect(() => {
    let newest = morph.workspace().at(-1)?.key ?? 0;
    return morph.onCompose(ws => {
      const key = ws.at(-1)?.key ?? 0;
      if (key > newest && !location.hash.startsWith("#/dashboard")) location.hash = "#/dashboard";
      newest = Math.max(newest, key);
    });
  }, []);
}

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
  useFollowCompose();
  return (
    <MorphProvider morph={morph} prefs={layoutPrefs}>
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
        <aside aria-label="Assistant" className="w-[380px] shrink-0 border-l border-slate-200 bg-white p-4">
          <div className="sticky top-4"><Assistant /></div>
        </aside>
      </div>
      {showClicks && <ClickCounter />}
    </div>
    </MorphProvider>
  );
}
