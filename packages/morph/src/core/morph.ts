import { checkSchema, type JSONSchema } from "./schema.js";

export type Layer = "fixed" | "personal" | "ondemand";
export type Effect = "read" | "write" | "irreversible";

export interface ComponentDef<P = any> {
  /** snake_case, unique; becomes the tool `website_show_<id>`. */
  id: string;
  /** Model-facing. */
  title: string;
  description: string;
  /** "fixed" components are never composable. */
  layer: Layer;
  /** inputSchema of show_<id>: runtime schema subset only, top-level object. */
  propsSchema: JSONSchema;
  /** The framework binding decides what this returns. */
  render: (props: P) => unknown;
}

export interface DataActionDef {
  name: string;
  description: string;
  /** "write" is refused: only irreversible actions are confirmed by the runtime (Decision 9). */
  effect: Effect;
  inputSchema: JSONSchema;
  execute: (args: any) => unknown;
}

/** The shape the runtime's actions.register() accepts. */
export interface SiteActionDefinition {
  name: string;
  description: string;
  effect: Effect;
  inputSchema: JSONSchema;
  execute: (args: any) => unknown;
}

export interface UsageEvent {
  id: string;
  type: "view" | "interact" | "compose" | "pin" | "hide";
  ts: number;
}

export interface RankProvider {
  rank(ids: string[]): Promise<string[]>;
  record(e: UsageEvent): void;
}

export interface WorkspaceEntry {
  /** Unique per entry, so the same component can be shown twice with other props. */
  key: number;
  id: string;
  props: Record<string, unknown>;
}

export type ComposeListener = (workspace: readonly WorkspaceEntry[]) => void;

export const MAX_WORKSPACE = 6;
const ID = /^[a-z][a-z0-9_]{0,74}$/; // "show_" + id stays within the runtime's 80-char name limit
const NAME = /^[A-Za-z][\w-]{0,79}$/;
const EMPTY: JSONSchema = { type: "object", properties: {}, additionalProperties: false };

export function createMorph() {
  const components = new Map<string, ComponentDef>();
  const data = new Map<string, DataActionDef>();
  const listeners = new Set<ComposeListener>();
  let workspace: WorkspaceEntry[] = [];
  let nextKey = 1;
  let rankProvider: RankProvider | null = null;

  const composable = () => [...components.values()].filter(c => c.layer !== "fixed");
  const generatedNames = () => [...composable().map(c => `show_${c.id}`), "clear_workspace", "get_workspace"];

  function setWorkspace(next: WorkspaceEntry[]) {
    workspace = next;
    for (const l of listeners) l(workspace);
  }

  function track(e: UsageEvent) {
    rankProvider?.record(e);
  }

  function show(id: string, props: Record<string, unknown>) {
    setWorkspace([...workspace, { key: nextKey++, id, props }].slice(-MAX_WORKSPACE));
    track({ id, type: "compose", ts: Date.now() });
    return { ok: true, shown: id, workspace: workspace.map(w => w.id) };
  }

  return {
    register(def: ComponentDef) {
      if (!ID.test(def.id)) throw new Error(`Component id must be snake_case (≤75 chars): ${def.id}`);
      if (components.has(def.id)) throw new Error(`Duplicate component: ${def.id}`);
      if (!def.title || !def.description) throw new Error(`Component ${def.id} needs a title and description.`);
      if (!["fixed", "personal", "ondemand"].includes(def.layer)) throw new Error(`Invalid layer for ${def.id}.`);
      if (typeof def.render !== "function") throw new Error(`Component ${def.id} needs a render function.`);
      checkSchema(def.propsSchema);
      if (def.propsSchema.type !== "object") throw new Error(`propsSchema of ${def.id} must be an object.`);
      if (data.has(`show_${def.id}`)) throw new Error(`show_${def.id} clashes with a data action.`);
      components.set(def.id, def);
    },

    registerData(def: DataActionDef) {
      if (!NAME.test(def.name)) throw new Error(`Invalid action name: ${def.name}`);
      if (data.has(def.name) || generatedNames().includes(def.name) || def.name.startsWith("show_")) throw new Error(`Duplicate or reserved action name: ${def.name}`);
      if (def.effect === "write") throw new Error(`${def.name}: use "irreversible" for data changes so the runtime asks the user first.`);
      if (def.effect !== "read" && def.effect !== "irreversible") throw new Error(`Invalid effect for ${def.name}.`);
      if (!def.description || typeof def.execute !== "function") throw new Error(`${def.name} needs a description and execute.`);
      checkSchema(def.inputSchema);
      if (def.inputSchema.type !== "object") throw new Error(`inputSchema of ${def.name} must be an object.`);
      data.set(def.name, def);
    },

    toSiteActions(): SiteActionDefinition[] {
      const titles = () => composable().map(c => ({ id: c.id, title: c.title, description: c.description }));
      return [
        ...[...data.values()].map(({ name, description, effect, inputSchema, execute }) => ({ name, description, effect, inputSchema, execute })),
        ...composable().map(c => ({
          name: `show_${c.id}`,
          description: `Show "${c.title}" in the user's workspace on this page. ${c.description} Changes no data. Up to ${MAX_WORKSPACE} panels; the oldest is dropped.`,
          effect: "read" as const,
          inputSchema: c.propsSchema,
          execute: (args: Record<string, unknown>) => show(c.id, args),
        })),
        {
          name: "clear_workspace",
          description: "Remove every panel from the user's workspace on this page. Changes no data.",
          effect: "read",
          inputSchema: EMPTY,
          execute: () => { setWorkspace([]); return { ok: true, workspace: [] }; },
        },
        {
          name: "get_workspace",
          description: "List the panels currently shown in the user's workspace and every component that can be shown. Call before showing panels to avoid duplicates.",
          effect: "read",
          inputSchema: EMPTY,
          execute: () => ({ ok: true, workspace: workspace.map(({ id, props }) => ({ id, props })), available: titles() }),
        },
      ];
    },

    agentToolNames(): string[] {
      return [...data.keys(), ...generatedNames()];
    },

    components(): ComponentDef[] {
      return [...components.values()];
    },

    workspace(): readonly WorkspaceEntry[] {
      return workspace;
    },

    /** Remove every panel (the UI's clear button; same as clear_workspace). */
    clear() {
      setWorkspace([]);
    },

    /** Remove one panel (the UI's dismiss button). */
    dismiss(key: number) {
      setWorkspace(workspace.filter(w => w.key !== key));
    },

    onCompose(listener: ComposeListener): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },

    setRankProvider(p: RankProvider) {
      rankProvider = p;
    },

    async rank(ids: string[]): Promise<string[]> {
      return rankProvider ? rankProvider.rank(ids) : ids;
    },

    track,
  };
}

export type Morph = ReturnType<typeof createMorph>;
