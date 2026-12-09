// Loaded by the agent runtime through agent-manifest.json "actions.module" ("./site-actions.js",
// a fixed-name Vite entry). It imports the same registry module as the page, so the actions
// act on the page's own store and workspace. Business rules stay in store.ts; Morph only wraps.
import { morph } from "./registry";

export function registerActions(actions: { register(definition: unknown): void }) {
  for (const definition of morph.toSiteActions()) actions.register(definition);
}
