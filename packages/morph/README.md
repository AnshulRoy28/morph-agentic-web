# @morph/sdk

Turns a site's registered components into site actions for the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) browser runtime, so an agent can rearrange the page around what the user asks for — using only components the site declared.

## Core API

```ts
import { createMorph } from "@morph/sdk";

const morph = createMorph();

morph.register({
  id: "expense_summary",            // snake_case → tool website_show_expense_summary
  title: "Expense summary",
  description: "Total spend for one month.",
  layer: "personal",                // "fixed" | "personal" | "ondemand"; fixed is never composable
  propsSchema: {                    // runtime schema subset only (no pattern/oneOf/$ref)
    type: "object",
    properties: { month: { type: "string", enum: ["2026-11", "2026-12"] } },
    required: ["month"],
    additionalProperties: false,
  },
  render: props => /* your framework */ null,
});

morph.registerData({                // site's own operations, passed through unchanged
  name: "mark_invoice_paid",
  description: "Mark an invoice paid.",
  effect: "irreversible",           // "read" | "irreversible"; "write" is refused
  inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
  execute: args => store.markInvoicePaid(args.id),
});

// site-actions.js loaded by agent-manifest.json "actions.module":
export function registerActions(actions) {
  for (const def of morph.toSiteActions()) actions.register(def);
}
// manifest "actions.agentTools" = morph.agentToolNames()
```

| Member | Purpose |
|---|---|
| `register(def)` | Add a component. Throws on bad id, duplicate, or a `propsSchema` the runtime would reject. |
| `registerData(def)` | Add a data action. Throws on `effect: "write"` (the reference runtime only confirms `irreversible`) or reserved names. |
| `toSiteActions()` | Data actions + `show_<id>` per composable component + `clear_workspace` + `get_workspace`. Generated ones are `read` (UI only). |
| `agentToolNames()` | Every name above, for the manifest. |
| `workspace()`, `onCompose(fn)`, `dismiss(key)` | On-demand panel state (max 6, oldest dropped). Renderers subscribe. |
| `setRankProvider(p)`, `rank(ids)`, `track(e)` | Personalization hook; without a provider, `rank` keeps registry order. |

## React binding (`@morph/sdk/react`)

```tsx
<MorphProvider morph={morph}>
  <MorphWorkspace fixed={<Header />} />
</MorphProvider>
```

Three layers: the **fixed** slot never moves; the **on-demand** panel shows what `show_*` composed (dismiss, "Pin to my dashboard", clear), announces it politely and moves focus to its heading; the **personal** grid lists `layer: "personal"` components plus pins. Grid order = pins (in pin order, ↑/↓ buttons) then `rank()`, computed **once per session**, minus hidden. Pins and hides persist in `localStorage` (`createLayoutPrefs`); "Reset layout" clears them. Personal widgets render with their schema's `default` values as props. A widget that throws is contained. Widgets report `view` and `interact` events through `morph.track`. Unstyled: style the `morph-*` classes.

## Personalization

```ts
const usage = createPersonalizer();          // IndexedDB "morph-usage", local only
morph.setRankProvider(usage);
usage.setEnabled(false);                     // stops recording; rank() returns registry order
await usage.clear();                          // "Clear my usage data"
usage.exportJson();                           // what is stored, as JSON
await usage.seed(demoHistory({ expense_summary: 6, gst_summary: 4 }));  // demo profiles
```

`score(id) = Σ weight(type) · 0.5^(ageDays / 7)` with interact 3, compose 2, view 1. At most 2000 events are kept (oldest dropped). Pins and hides are not scored here; they live in the layout prefs, so clearing usage never loses them.

## Safety model

The model can only show components that were registered, because only registered ids become tools. The runtime validates arguments against each `inputSchema` before `execute` runs and asks the user before every `irreversible` action. Morph never calls a data action itself.

## Schema check

`src/core/schema.ts` is a typed copy of `checkSchema` from the vendored runtime (`vendor/agentify-website/runtime/actions.js`, Apache-2.0), copied rather than imported so the package builds standalone. A parity test compares both on a set of schemas.
