// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMorph, createLayoutPrefs, type ComponentDef } from "../../src/index.js";
import { MorphProvider, MorphWorkspace } from "../../src/react/index.js";

afterEach(cleanup);

const obj = (properties: Record<string, any> = {}) => ({ type: "object" as const, properties, additionalProperties: false as const });
const comp = (id: string, layer: ComponentDef["layer"], propsSchema = obj()): ComponentDef => ({
  id, title: `Title ${id}`, description: `${id}.`, layer, propsSchema,
  render: (p: any) => <p data-testid={`body-${id}`}>{id}:{JSON.stringify(p)}</p>,
});

function setup(rankOrder?: string[]) {
  const m = createMorph();
  m.register(comp("alpha", "personal", obj({ month: { type: "string", default: "2026-12" } })));
  m.register(comp("beta", "personal"));
  m.register(comp("gamma", "personal"));
  m.register(comp("panel", "ondemand", obj({ status: { type: "string", enum: ["paid", "unpaid"] } })));
  const events: string[] = [];
  m.setRankProvider({ rank: async ids => rankOrder ?? ids, record: e => events.push(`${e.type}:${e.id}`) });
  const prefs = createLayoutPrefs(null);
  const utils = render(<MorphProvider morph={m} prefs={prefs}><MorphWorkspace fixed={<nav>FIXED NAV</nav>} /></MorphProvider>);
  const grid = () => [...utils.container.querySelectorAll(".morph-personal [data-morph-id]")].map(e => e.getAttribute("data-morph-id"));
  const show = (name: string, args: object) => act(() => { m.toSiteActions().find(a => a.name === name)!.execute(args); });
  return { m, prefs, events, grid, show, ...utils };
}

describe("MorphWorkspace", () => {
  it("renders all three layers: fixed, on-demand after show_*, personal ordered by the RankProvider", async () => {
    const { grid, show } = setup(["gamma", "alpha", "beta"]);
    expect(screen.getByText("FIXED NAV")).toBeTruthy();
    expect(screen.queryByLabelText("Your workspace")).toBeNull();
    await act(async () => {});
    expect(grid()).toEqual(["gamma", "alpha", "beta"]);
    show("show_panel", { status: "unpaid" });
    const ws = screen.getByLabelText("Your workspace");
    expect(within(ws).getByTestId("body-panel").textContent).toBe('panel:{"status":"unpaid"}');
  });

  it("personal widgets get schema defaults as props", async () => {
    setup();
    expect((await screen.findByTestId("body-alpha")).textContent).toBe('alpha:{"month":"2026-12"}');
  });

  it("announces and focuses a newly composed panel", async () => {
    const { show } = setup();
    show("show_panel", { status: "paid" });
    expect(screen.getByText("Showing Title panel.")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Title panel");
  });

  it("order stays stable within a session even as usage accrues", async () => {
    const { grid, events } = setup(["beta", "gamma", "alpha"]);
    await act(async () => {});
    const before = grid();
    expect(before).toEqual(["beta", "gamma", "alpha"]);
    fireEvent.click(screen.getByTestId("body-alpha"));
    fireEvent.click(screen.getByTestId("body-alpha"));
    expect(events).toContain("interact:alpha");
    expect(grid()).toEqual(before);
  });

  it("pin moves to the front without reshuffling the rest; move/unpin; hide removes; reset restores", async () => {
    const { grid, prefs } = setup(["alpha", "beta", "gamma"]);
    await act(async () => {});
    fireEvent.click(screen.getByLabelText("Pin Title gamma"));
    expect(grid()).toEqual(["gamma", "alpha", "beta"]);
    fireEvent.click(screen.getByLabelText("Pin Title beta"));
    fireEvent.click(screen.getByLabelText("Move Title beta up"));
    expect(grid()).toEqual(["beta", "gamma", "alpha"]);
    fireEvent.click(screen.getByLabelText("Hide Title gamma"));
    expect(grid()).toEqual(["beta", "alpha"]);
    expect(prefs.get()).toEqual({ pinned: ["beta"], hidden: ["gamma"] });
    fireEvent.click(screen.getByText("Reset layout"));
    expect(grid()).toEqual(["alpha", "beta", "gamma"]);
  });

  it("on-demand panels: pin to dashboard, dismiss, clear", async () => {
    const { grid, show, m } = setup();
    show("show_panel", { status: "paid" });
    fireEvent.click(screen.getByLabelText("Pin Title panel to my dashboard"));
    expect(grid()[0]).toBe("panel");
    fireEvent.click(screen.getByLabelText("Dismiss Title panel"));
    expect(screen.queryByLabelText("Your workspace")).toBeNull();
    show("show_panel", { status: "paid" });
    fireEvent.click(screen.getByLabelText("Clear workspace"));
    expect(m.workspace()).toEqual([]);
  });

  it("a widget that throws is contained", () => {
    const m = createMorph();
    m.register({ ...comp("boom", "personal"), render: () => { throw new Error("x"); } });
    m.register(comp("fine", "personal"));
    const err = console.error;
    console.error = () => {};
    try {
      render(<MorphProvider morph={m} prefs={createLayoutPrefs(null)}><MorphWorkspace /></MorphProvider>);
      expect(screen.getByRole("alert").textContent).toContain("could not be shown");
      expect(screen.getByTestId("body-fine")).toBeTruthy();
    } finally { console.error = err; }
  });
});

describe("createLayoutPrefs", () => {
  it("persists to storage and survives corrupt entries", () => {
    const mem = new Map<string, string>();
    const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    createLayoutPrefs(kv).pin("a");
    expect(createLayoutPrefs(kv).get().pinned).toEqual(["a"]);
    mem.set("morph:layout", "{nope");
    expect(createLayoutPrefs(kv).get()).toEqual({ pinned: [], hidden: [] });
  });
});
