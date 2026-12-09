// React binding: three layers (fixed / on-demand / personal), plan Decision 5.
// Unstyled apart from class names (morph-*); the host site styles them.
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { ComponentDef, Morph, WorkspaceEntry } from "../core/morph.js";
import type { JSONSchema } from "../core/schema.js";
import { createLayoutPrefs, personalOrder, type LayoutPrefsStore } from "../layout/prefs.js";

interface Ctx { morph: Morph; prefs: LayoutPrefsStore }
const MorphContext = createContext<Ctx | null>(null);

export function MorphProvider({ morph, prefs, children }: { morph: Morph; prefs?: LayoutPrefsStore; children: ReactNode }) {
  const value = useMemo(() => ({ morph, prefs: prefs ?? createLayoutPrefs() }), [morph, prefs]);
  return <MorphContext.Provider value={value}>{children}</MorphContext.Provider>;
}

export function useMorph(): Ctx {
  const ctx = useContext(MorphContext);
  if (!ctx) throw new Error("useMorph must be used inside <MorphProvider>.");
  return ctx;
}

/** Props for a widget shown without agent-chosen props: the schema's `default` values. */
export function defaultProps(schema: JSONSchema): Record<string, unknown> {
  return Object.fromEntries(Object.entries(schema.properties ?? {}).filter(([, s]) => s.default !== undefined).map(([k, s]) => [k, s.default]));
}

class Boundary extends Component<{ title: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(`Morph widget "${this.props.title}" failed`, error); }
  render() { return this.state.failed ? <p role="alert" className="morph-error">{this.props.title} could not be shown.</p> : this.props.children; }
}

// Called as a child of Boundary, so a throwing render is caught there.
function Render({ def, props }: { def: ComponentDef; props: Record<string, unknown> }) {
  return <>{def.render(props) as ReactNode}</>;
}

let nextId = 0;

function Widget({ def, props, headingRef, controls }: { def: ComponentDef; props: Record<string, unknown>; headingRef?: (el: HTMLHeadingElement | null) => void; controls: ReactNode }) {
  const { morph } = useMorph();
  const [headingId] = useState(() => `morph-h-${def.id}-${++nextId}`);
  useEffect(() => { morph.track({ id: def.id, type: "view", ts: Date.now() }); }, [morph, def.id]);
  return (
    <section className="morph-widget" aria-labelledby={headingId} data-morph-id={def.id}
      onClickCapture={e => { if (!(e.target as Element).closest("[data-morph-control]")) morph.track({ id: def.id, type: "interact", ts: Date.now() }); }}>
      <div className="morph-widget-bar">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="morph-widget-title">{def.title}</h2>
        <div className="morph-widget-controls" data-morph-control>{controls}</div>
      </div>
      <Boundary title={def.title}><Render def={def} props={props} /></Boundary>
    </section>
  );
}

const btn = (label: string, onClick: () => void, aria?: string, disabled?: boolean) => (
  <button type="button" className="morph-btn" onClick={onClick} aria-label={aria} disabled={disabled}>{label}</button>
);

export function MorphWorkspace({ fixed, emptyHint }: { fixed?: ReactNode; emptyHint?: ReactNode }) {
  const { morph, prefs } = useMorph();
  const subscribeWorkspace = useCallback((cb: () => void) => morph.onCompose(() => cb()), [morph]);
  const workspace = useSyncExternalStore(subscribeWorkspace, morph.workspace, morph.workspace);
  const layout = useSyncExternalStore(prefs.subscribe, prefs.get, prefs.get);
  const defs = useMemo(() => new Map(morph.components().map(c => [c.id, c])), [morph]);
  const composable = useMemo(() => new Set([...defs.values()].filter(c => c.layer !== "fixed").map(c => c.id)), [defs]);
  const personalIds = useMemo(() => [...defs.values()].filter(c => c.layer === "personal").map(c => c.id), [defs]);

  // Rank once per session (Decision 5): later usage never reshuffles the grid mid-session.
  const [ranked, setRanked] = useState<string[]>(personalIds);
  useEffect(() => {
    let live = true;
    morph.rank(personalIds).then(r => { if (live) setRanked(r.filter(id => personalIds.includes(id))); }).catch(() => {});
    return () => { live = false; };
  }, [morph, personalIds]);
  const order = personalOrder(ranked, layout, composable);

  // Announce and focus each newly composed panel.
  const [announcement, setAnnouncement] = useState("");
  const lastKey = useRef(workspace.at(-1)?.key ?? 0);
  const headings = useRef(new Map<number, HTMLHeadingElement>());
  useEffect(() => {
    const newest = workspace.at(-1);
    if (newest && newest.key > lastKey.current) {
      setAnnouncement(`Showing ${defs.get(newest.id)?.title ?? newest.id}.`);
      headings.current.get(newest.key)?.focus();
    }
    lastKey.current = Math.max(lastKey.current, newest?.key ?? 0);
  }, [workspace, defs]);

  const pin = (id: string) => { prefs.pin(id); morph.track({ id, type: "pin", ts: Date.now() }); };
  const hide = (id: string) => { prefs.hide(id); morph.track({ id, type: "hide", ts: Date.now() }); };

  return (
    <div className="morph-workspace">
      {fixed && <div className="morph-fixed">{fixed}</div>}
      <p className="morph-sr-only" aria-live="polite" style={srOnly}>{announcement}</p>
      {workspace.length > 0 && (
        <section className="morph-ondemand" aria-label="Your workspace">
          <div className="morph-section-bar">
            <h2 className="morph-section-title">Your workspace</h2>
            {btn("Clear", () => morph.clear(), "Clear workspace")}
          </div>
          <div className="morph-ondemand-list">
            {workspace.map((w: WorkspaceEntry) => {
              const def = defs.get(w.id);
              if (!def) return null;
              return (
                <Widget key={w.key} def={def} props={w.props}
                  headingRef={el => { if (el) headings.current.set(w.key, el); else headings.current.delete(w.key); }}
                  controls={<>
                    {layout.pinned.includes(w.id) ? <span className="morph-note">Pinned</span> : btn("Pin to my dashboard", () => pin(w.id), `Pin ${def.title} to my dashboard`)}
                    {btn("Dismiss", () => morph.dismiss(w.key), `Dismiss ${def.title}`)}
                  </>} />
              );
            })}
          </div>
        </section>
      )}
      <section className="morph-personal" aria-label="My dashboard">
        <div className="morph-section-bar">
          <h2 className="morph-section-title">My dashboard</h2>
          {btn("Reset layout", () => prefs.reset())}
        </div>
        {order.length === 0 ? (emptyHint ?? <p className="morph-note">Nothing here yet.</p>) : (
          <div className="morph-grid">
            {order.map(id => {
              const def = defs.get(id)!;
              const p = layout.pinned.indexOf(id);
              return (
                <Widget key={id} def={def} props={defaultProps(def.propsSchema)}
                  controls={<>
                    {p >= 0 ? <>
                      {btn("↑", () => prefs.move(id, -1), `Move ${def.title} up`, p === 0)}
                      {btn("↓", () => prefs.move(id, 1), `Move ${def.title} down`, p === layout.pinned.length - 1)}
                      {btn("Unpin", () => prefs.unpin(id), `Unpin ${def.title}`)}
                    </> : btn("Pin", () => pin(id), `Pin ${def.title}`)}
                    {btn("Hide", () => hide(id), `Hide ${def.title}`)}
                  </>} />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

const srOnly = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;
