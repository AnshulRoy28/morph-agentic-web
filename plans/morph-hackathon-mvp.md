# Blueprint: Morph — adaptive interface layer for the Open Agentic Web (hackathon MVP)

> Objective: ship a public, spec-conforming open agentic website that demonstrates Morph — an SDK that turns a site's registered components into agent-composable site actions, so the site rearranges itself around each user's intent and habits — and submit it to the Cognizant Open Agentic Web Challenge.

| | |
|---|---|
| Created | 2026-12-07 |
| Hard deadline | **2027-01-11 16:00 UTC** (Devpost submission) |
| Internal freeze | 2027-01-08 (feature freeze; only fixes, video, docs after this) |
| Spec | MVP Profile 0.3 — https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md |
| Reference | https://github.com/cognizant-ai-labs/agentic-web (agentify-website skill, runtime, Marrow Point examples) |
| Workflow | git + GitHub CLI available → branch/PR per step. Repo does not exist yet (created in Step 1). |
| Status | S1 done 2026-12-07 (repo https://github.com/AnshulRoy28/morph-agentic-web, CI green). S2 (#2) + S3 (#1) merged 2026-12-09; baseline 15 clicks / 8 page views. S4 (#3) + S6 (#5) merged 2026-12-09. S5 (#6) merged 2026-12-09: 24 tools, check_partner OK; live model turn not yet tested. Next: S7 (S9 optional) |

---

## 0. Decisions already made (do not re-litigate)

1. **Components are declared, not auto-extracted.** Developers register components with `morph.register(...)`. Automatic analysis (`morph analyze`) is P1 and only *proposes* registrations for human approval.
2. **Morph is built on the spec's own site-action mechanism.** Every Morph capability reaches the model as a `website_*` tool registered through the nsDeploy runtime's `registerActions(actions)` hook (see `examples/marrow_point_pizza_agentified/site-actions.js` in the reference repo). No separate agent server; the browser runtime is the only agent executor.
3. **UI composition = one site action per composable component.** The runtime's `checkSchema` (runtime/actions.js) supports only a JSON-Schema subset — no `oneOf`/`anyOf`/`$ref`/`pattern`, every object needs `properties` + `additionalProperties:false` — so a single polymorphic `compose_workspace` is impossible. Instead Morph generates `show_<component_id>` (effect `read`: UI-only, changes no data, so no confirm dialog) with that component's flat props schema, plus `clear_workspace` (`read`). Each `show_*` appends to the on-demand panel (max 6, oldest dropped). The model can only place components that exist because only registered ids become tools. Validation uses the runtime's exported `validateData`/`checkSchema` — no ajv. **json-render / A2UI are not dependencies.** Dates/months in props use `enum` (e.g. last 12 months) or `format:"date"`, never `pattern`.
4. **One flagship demo site, built by us**, in one concrete domain: **"Ledgerly" — finance back-office for Indian small businesses** (expenses, invoices, GST summary, vendors, budgets, reports, settings). ~10 features across ~6 pages, in-memory/IndexedDB mock data. A second site is P1.
5. **Layout stability rules:** fixed layer never moves; personalized layer re-ranks only at session start (never mid-session); on-demand layer is dismissible and cleared on request.
6. **Personalization is a scoring function**, not ML: `score = Σ decay(age) · weight(event)` + pin boost, hidden = excluded. Stored in IndexedDB, user-clearable, can be disabled.
7. **Inference:** BYOK via the runtime's settings panel; default router hosted Otari `https://api.otari.ai/api/v1`, model `alibaba/qwen3.8-flash` (reference default; must support tool calls).
8. **Stack:** Vite + React + TypeScript + Tailwind for the demo; SDK is framework-agnostic TS core + a thin React binding. Node ≥ 22. Our tests use Vitest; the vendored skill's own `node --test` suites are not run in CI (vendor is untouched).
9. **Only `irreversible` actions get a confirm dialog in the reference runtime** (runtime/index.js; SKILL.md lists it as a limit), while spec §3.1 says writes MUST be shown before running. Therefore **every data-changing action is registered `irreversible`** and gets an entry in site.js `DIALOGS`. UI-only actions are `read`.
10. **Runtime/page module sharing:** `site-actions.js` and `site.js` are built as extra Vite entries with fixed output names (`build.rollupOptions.input` + `output.entryFileNames: "[name].js"`). Rollup puts the store and Morph core in shared chunks, so the page and the runtime import the same module instances. Fallback if that fails in S5: page sets `window.LedgerlyMorph` and `site-actions.js` awaits a ready-promise.
11. **Catalog is JSX-free.** Component ids, titles, descriptions, props schemas and data-action definitions live in `apps/ledgerly/src/morph/catalog.ts` (no React imports); `registry.ts` binds catalog entries to React renderers. Node scripts import the catalog via `tsx`.

## 1. Priority map

| Priority | Scope |
|---|---|
| P0 | Steps 1–6, 8, 10, 11 |
| P1 | Step 7 (voice), Step 9 (`morph analyze`), second demo site |
| Cut | Browser extension, arbitrary third-party site conversion, cross-site *component* rendering (spec: cross-site actions are an extension) |

## 2. Dependency graph

```
S1 bootstrap
 ├─► S2 Ledgerly baseline site ──────────────┐
 └─► S3 Morph SDK core (registry→actions) ──┬┴─► S5 agentify Ledgerly ─┬─► S7 voice (P1)
                                            ├─► S4 layout + renderer ──┘  ├─► S8 peer interop
                                            ├─► S6 personalization ───────┤
                                            └─► S9 morph analyze (P1) ────┤
                                                                           ▼
                                                              S10 deploy + harden ─► S11 submission
```

S5 needs S2, S3, S4. S6 plugs into the layout only via the `RankProvider` interface defined in S3, so S6 may land before or after S5.

**Parallel lanes**
- After S1: **S2 ∥ S3**
- After S3: **S4 ∥ S6 ∥ S9** (S2 may still be running)
- After S5: **S7 ∥ S8**

## 3. Calendar

| Week | Dates | Steps |
|---|---|---|
| 1 | Dec 7–13 | S1, S2, S3 |
| 2 | Dec 14–20 | S4, S6, S5 start |
| 3 | Dec 21–27 | S5 finish, S8, S7 |
| 4 | Dec 28–Jan 3 | S9 (if on track), S10 |
| 5 | Jan 4–11 | Freeze Jan 8, S11, buffer |

## 4. Invariants (check after every step)

1. `npm run build` and `npm test` pass from the repo root.
2. No secrets in git: `git grep -nE "sk-[A-Za-z0-9]{10,}|api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9]{10,}" -- . ':!plans' ':!vendor'` returns nothing.
3. After S5: `npm run check:network` exits 0.
4. The model cannot render an unregistered component: the set of `show_*` tools equals the composable registry ids, and every generated `inputSchema` passes the runtime's `checkSchema` (unit tests from S3).
5. Every data-changing action is `irreversible` and has a `DIALOGS` entry; no `write`-effect actions exist (Decision 9). Morph never calls a data handler on the model's behalf outside the runtime.

## 5. Git workflow (every step)

```
git switch main && git pull
git switch -c step-<N>-<slug>
# work, commit small
npm run build && npm test
git push -u origin HEAD
gh pr create --fill --title "Step <N>: <title>"
# CI green → squash-merge → delete branch
```
Rollback for any step = revert its squash commit on `main`. Parallel steps live on separate branches and touch disjoint paths (listed per step).

---

## Step 1 — Bootstrap repo, toolchain and vendored runtime

**Model tier:** default · **Depends on:** — · **Parallel with:** — · **Priority:** P0

**Context brief.** Folder `C:\Users\royan\Programming\Hackathons\Cognizant web hackathon` holds only `plans/`; not yet a git repo. Everything must be open source (challenge rule). The reference repo `cognizant-ai-labs/agentic-web` ships the browser runtime at `skills/agentify-website/runtime/` and scripts at `skills/agentify-website/scripts/` (`build_network.mjs`, `serve_site.mjs`, `check_partner.mjs`; Node ≥ 22; local Node is v24). Its README says to copy the runtime **unchanged** and that the repo changes often.

**Tasks**
1. `git init`, `.gitignore` (node_modules, dist, .env*, coverage, tmp).
2. npm workspaces layout:
   ```
   packages/morph/           # SDK (TS core + React binding)
   apps/ledgerly/            # demo site (Vite + React + TS + Tailwind)
   vendor/agentify-website/  # the WHOLE skill folder (SKILL.md, runtime/, scripts/, references/, templates/, …) — pinned
   plans/
   ```
3. Clone the reference repo into the scratchpad (not the project), copy `skills/agentify-website/` into `vendor/agentify-website/`, record the source commit SHA in `vendor/agentify-website/VENDORED_FROM.txt`. Do not edit vendored files.
4. Read `vendor/agentify-website/SKILL.md`, `runtime/actions.js` (`register`, `checkSchema`, `validateData` and the supported JSON-Schema subset), `runtime/index.js` (confirmation path), `templates/site.js` (`GREETING`, `DIALOGS`, `reviewDetails`), and `references/bundle_and_hosting.md`. Write the facts into `plans/runtime-notes.md`: register() shape, supported schema keywords, which effects confirm, how text is submitted to the assistant input, required `_headers`/CSP rules. S3, S5, S7 and S10 depend on this file.
5. Root scripts: `build`, `test`, `dev` (ledgerly), `check:network` (= `node vendor/agentify-website/scripts/build_network.mjs apps/ledgerly/public/ledgerly.hocon --manifest apps/ledgerly/public/agent-manifest.json --check`; not in CI until S5). Add `tsx` as a root devDependency (Decision 11).
6. Vitest in both workspaces, one trivial passing test each.
7. GitHub Actions: `npm ci && npm run build && npm test` on PRs and `main`.
8. **Ask the user before** `gh repo create <name> --public --source . --push` (public repo is outward-facing) and which LICENSE (MIT or Apache-2.0). Check that the vendored skill's license permits redistribution; keep its LICENSE file.

**Verification**
```
npm ci && npm run build && npm test
git log --oneline -1
gh repo view --json url
```

**Exit criteria:** public repo exists, CI green on `main`, vendored runtime present with recorded SHA, `plans/runtime-notes.md` written.

**Rollback:** delete repo / folder; nothing depends on it yet.

---

## Step 2 — Ledgerly baseline site (no agents)

**Model tier:** default · **Depends on:** S1 · **Parallel with:** S3 (and S4/S6/S9) · **Priority:** P0
**Touches only:** `apps/ledgerly/**` except `apps/ledgerly/public/**` agent files, `apps/ledgerly/vite.config.ts` entries, `apps/ledgerly/src/morph/**` (all S5)

**Context brief.** Demo site for a concrete audience: owner/accountant of an Indian small business. It must look like a real, slightly bloated SaaS — that bloat is what Morph fixes. Pattern to copy from the reference pizza example: **all UI buttons and future agent actions call the same methods on one app object** (`App.page.*` in `examples/marrow_point_pizza_agentified/script.js`), returning `{ok:false, reason, field}` on refusal and changing nothing. The store must be a plain TS module with no React imports, so the page and the runtime-loaded `site-actions.js` entry share one instance (Decision 10; wired in S5).

**Tasks**
1. Store `src/store.ts` with seeded mock data (12 months of expenses with categories, invoices, vendors, budgets, GST quarters). Methods: `getExpenses({from,to,category?})`, `summarizeExpenses({month})`, `compareMonths({a,b})`, `listInvoices({status?})`, `createInvoice(draft)`, `markInvoicePaid(id, expectedVersion)`, `getGstSummary({quarter})`, `listVendors()`, `getBudgets()`, `setBudget(category, amount)`, `exportReport({kind, period})` (triggers a CSV download). Writes carry a `version` like the pizza cart.
2. Feature components (props-driven, read data from the store only): `ExpenseSummaryCard`, `ExpenseTable`, `CategoryBreakdownChart`, `MonthComparisonCard`, `InvoiceList`, `InvoiceForm`, `GstSummaryCard`, `VendorList`, `BudgetTracker`, `ReportDownloadButton`.
3. Classic multi-page nav (hash routes): Dashboard, Expenses, Invoices, Tax/GST, Vendors, Reports, Settings. Header/nav/account = future fixed layer.
4. Dev-only click counter overlay (toggle via `?clicks=1`) for the before/after metric.
5. Unit tests for store methods (refusals, version checks, comparison math).

**Verification**
```
npm test -w apps/ledgerly
npm run dev   # manually complete the 3 demo tasks from Step 5 §4 and count clicks
```

**Exit criteria:** every feature reachable by classic navigation; baseline click counts for the 3 demo tasks recorded in `apps/ledgerly/BASELINE.md`.

**Rollback:** revert squash commit.

---

## Step 3 — Morph SDK core: registry → site actions

**Model tier:** strongest · **Depends on:** S1 · **Parallel with:** S2 · **Priority:** P0
**Touches only:** `packages/morph/src/core/**`, `packages/morph/test/core/**`, `packages/morph/README.md`, `packages/morph/package.json` + lockfile (add **all** SDK deps for S4/S6 here: `react` peer, `@testing-library/react`, `jsdom`, `fake-indexeddb`, so S4 ∥ S6 never touch package files)

**Context brief.** Read `plans/runtime-notes.md` first (Decisions 3, 9, 10 explain why the design looks like this). The reference runtime loads `actions.module` from `agent-manifest.json` and calls its exported `registerActions(actions)`; each `actions.register({name, description, effect: "read"|"write"|"irreversible", inputSchema, execute})`. Only names listed in manifest `actions.agentTools` become model tools (`website_<name>`). The runtime validates args against `inputSchema` and asks the user to confirm `irreversible`. Morph's job: turn a component registry into exactly such definitions, so the spec's own machinery enforces safety. If `runtime-notes.md` contradicts this brief, the notes win.

**API to implement**
```ts
type Layer = "fixed" | "personal" | "ondemand";
interface ComponentDef<P> {
  id: string;                         // snake_case, unique
  title: string; description: string; // model-facing
  layer: Layer;                       // "fixed" ones are never composable
  propsSchema: JSONSchema;            // inputSchema of show_<id>; runtime schema subset only
  render: (props: P) => unknown;      // framework binding decides type
}
interface DataActionDef { name: string; description: string; effect: "read"|"write"|"irreversible"; inputSchema: JSONSchema; execute: (args: any) => unknown }
interface UsageEvent { id: string; type: "view"|"interact"|"compose"|"pin"|"hide"; ts: number }
interface RankProvider { rank(ids: string[]): Promise<string[]>; record(e: UsageEvent): void; }

createMorph(): {
  register(def: ComponentDef<any>): void;
  registerData(def: DataActionDef): void;   // pass-through to site actions
  toSiteActions(): SiteActionDefinition[];  // data actions + generated actions below
  agentToolNames(): string[];               // for manifest actions.agentTools
  onCompose(listener): () => void;          // renderer subscribes
  setRankProvider(p: RankProvider): void;   // S6 plugs in
  track(e: UsageEvent): void;               // forwards to RankProvider
}
```
Generated actions (all effect `read` — UI only, Decision 3):
- `show_<id>` for each composable component: `inputSchema` = that component's flat `propsSchema` (object, `properties`, `additionalProperties:false`). `execute` emits `{id, props}` to `onCompose`, returns `{ok:true, shown:id, workspace:[ids]}`. The runtime validates args before `execute`.
- `clear_workspace`: empties the on-demand panel.
- `get_workspace`: returns current on-demand ids + composable component titles/descriptions (helps the model avoid duplicates).
`register()` throws if `propsSchema` fails the runtime's `checkSchema` (import it from the vendored runtime via a relative path or copy its signature — note which in the README), and throws if a data action's effect is `write` (Decision 9).

**Tasks**
1. Implement with zero framework deps in `src/core`.
2. Tests: `show_*` names == composable registry ids (invariant 4); every generated `inputSchema` passes vendored `checkSchema`; fixed-layer ids excluded; `pattern`/`oneOf` schemas rejected at register time; 7th show drops the oldest; duplicate id throws; `write` effect throws; `agentToolNames()` == names in `toSiteActions()`.
3. `packages/morph/README.md` documents the API.

**Verification:** `npm test -w packages/morph`

**Exit criteria:** tests green; a sample registry of 3 fake components produces definitions with the same shape as the pizza example's.

**Rollback:** revert; S4/S5/S6/S9 blocked until re-landed.

---

## Step 4 — Adaptive layout manager + React renderer

**Model tier:** default · **Depends on:** S3 · **Parallel with:** S6, S9, S2 · **Priority:** P0
**Touches only:** `packages/morph/src/react/**`, `packages/morph/src/layout/**`, `packages/morph/test/react/**`, `packages/morph/example/**`

**Context brief.** Three layers (Decision 5). On-demand widgets arrive via `morph.onCompose`. Personal-layer order comes from `RankProvider.rank()` (S6); until S6 lands, use registry order. Users can pin, hide, reorder and reset. Accessibility basics are non-negotiable.

**Tasks**
1. `<MorphProvider morph={m}>` and `<MorphWorkspace fixed={<Header/>} />` rendering: fixed slot → on-demand panel (title, dismiss, "pin to my dashboard") → personal grid.
2. Personal order computed **once per session** at mount; pins/hides apply immediately but never reshuffle other widgets.
3. Pin/hide/reorder via keyboard-accessible move up/down buttons (drag optional); "Reset layout". Persist through RankProvider, localStorage fallback.
4. `aria-live="polite"` announcement on compose; focus moves to the new panel heading; respects `prefers-reduced-motion`.
5. Every widget wrapper calls `morph.track({type:"view"|"interact", id, ts})`.
6. Tests (React Testing Library): compose renders widgets; order stable across re-renders in a session; hide removes; reset restores.

**Verification:** `npm test -w packages/morph`

**Exit criteria:** an RTL test mounts `MorphWorkspace` with fake components and asserts all three layers render (fixed present; on-demand appears after a `show_*` execute; personal grid ordered by a stub RankProvider).

**Rollback:** revert.

---

## Step 5 — Agentify Ledgerly with Morph (spec conformance core)

**Model tier:** strongest · **Depends on:** S2, S3, S4 · **Parallel with:** S6, S9 · **Priority:** P0
**Touches only:** `apps/ledgerly/src/morph/**` (`catalog.ts`, `registry.ts`, `site-actions.ts`, `site.ts`), `apps/ledgerly/public/agent-manifest.json`, `apps/ledgerly/public/ledgerly.hocon`, `apps/ledgerly/public/runtime/**` (copied), generated `apps/ledgerly/public/{ledgerly.network.json, agent-mcp.json, .well-known/**, bridge/**}`, `apps/ledgerly/public/assistant.css`, `apps/ledgerly/index.html`, `apps/ledgerly/src/App.tsx`, `apps/ledgerly/vite.config.ts`, `apps/ledgerly/scripts/**`, `apps/ledgerly/package.json`, CI workflow

**Context brief.** Read `vendor/agentify-website/SKILL.md` fully and `plans/runtime-notes.md`; follow the skill for manifest, HOCON, build and serve; the pizza example is the closest template. Ledgerly components (S2) are registered with Morph (S3) and rendered in the workspace (S4). The front agent's job is **intent → workspace**, not long chat answers. `build_network.mjs` expects the runtime at `<hocon dir>/runtime`, and the templates' `site.js` loads `./runtime/index.js`.

**Tasks**
1. `src/morph/catalog.ts` (JSX-free, Decision 11): every S2 feature component with a `propsSchema` (e.g. `month_comparison {a: enum(last 12 "YYYY-MM"), b: same}`); header/nav as `fixed`. Data actions: `create_invoice`, `mark_invoice_paid`, `set_budget` = **irreversible** (Decision 9); `export_report` and getters = read. `registry.ts` binds catalog entries to React renderers.
2. Copy `vendor/agentify-website/runtime/` to `apps/ledgerly/public/runtime/` unchanged (`scripts/copy-runtime.mjs`, run in `build`).
3. `src/morph/site-actions.ts` exporting `registerActions` (delegates to `morph.toSiteActions()`) and `src/morph/site.ts` adapted from `vendor/agentify-website/templates/site.js` (set `GREETING`; `DIALOGS` + `reviewDetails` entries for every irreversible action). Build both as fixed-name Vite entries (Decision 10). Mount the assistant from `templates/assistant-section.html` + `assistant.css`, including the ⚙ AI model settings (BYOK) panel.
4. `ledgerly.hocon`: one front agent `ledgerly_morph` (add a sub-agent only after a measured failure). Instructions: call `website_get_workspace` → data reads to ground numbers → one or more `website_show_*`; reply in ≤2 sentences; never state numbers not from tool results; say plainly what the site can't do. Include `max_steps`.
5. `agent-manifest.json`: network, `front_man`, `hocon`, `llm_router` (Otari default + BYOK), `peer_policy` closed, `actions.module: "./site-actions.js"`, `actions.agentTools` written by `scripts/sync-agent-tools.ts` (run via `tsx`, imports `catalog.ts`), `sample_queries` = the 3 demo intents:
   1. "Show my expenses this month vs last month and let me download the report."
   2. "What GST do I owe this quarter and which invoices are unpaid?"
   3. "I'm over budget on travel — show me where."
6. `build` script order: `copy-runtime` → `sync-agent-tools` → `build_network.mjs` (emits network JSON, `agent-mcp.json`, `.well-known/`, `bridge/` into `public/`) → `vite build` (copies `public/` into `dist/`). Add `check:network` to CI.
7. Serve `dist/` with `serve_site.mjs`; run the 3 intents with a real key; record click counts vs `BASELINE.md`. **Tell the user** to use a low-spending-limit key: on localhost the runtime mirrors the key to a cookie other local pages can read; delete the saved setup afterwards.
8. Verify Decision 10: a chat action changes data and the classic page view updates without reload. If not, switch to the `window.LedgerlyMorph` fallback.

**Verification**
```
npm run build && npm test
npm run check:network
node vendor/agentify-website/scripts/serve_site.mjs apps/ledgerly/dist --port 8090
node vendor/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8090/ledgerly
```

**Exit criteria:** `check:network` and `check_partner` exit 0; all 3 intents produce correct workspaces with grounded numbers; marking an invoice paid via chat shows the confirm dialog.

**Rollback:** revert; site falls back to the S2 baseline.

---

## Step 6 — Personalization engine

**Model tier:** default · **Depends on:** S3 · **Parallel with:** S4, S5, S9 · **Priority:** P0
**Touches only:** `packages/morph/src/personalize/**`, `packages/morph/test/personalize/**` (deps already added in S3); integration into Ledgerly Settings page happens in a follow-up commit after S5 lands (`apps/ledgerly/src/pages/Settings.tsx`, `apps/ledgerly/src/morph/registry.ts` one line)

**Context brief.** Implements `RankProvider` from S3; scoring per Decision 6. Local-only, clearable, disable-able. A seed function must pre-load ~3 weeks of plausible usage so personalization is visible in a 2-minute video.

**Tasks**
1. IndexedDB store (raw IndexedDB; no new dep). Cap at 2000 events, drop oldest.
2. `score(id) = Σ w(type)·0.5^(ageDays/7)` with weights `interact 3, compose 2, view 1`; pinned first in pin order; hidden excluded. Add a `// ponytail:` comment naming the heuristic ceiling.
3. `clear()`, `setEnabled(false)` (stops recording, returns registry order), `exportJson()`.
4. `seedDemoHistory(profile)` with "owner" (expenses/GST heavy) and "accountant" (invoices/vendors heavy) profiles.
5. Tests with a fake clock (`fake-indexeddb` for IndexedDB in Vitest): decay ordering, pins, hides, disabled mode, cap.

**Verification:** `npm test -w packages/morph`

**Exit criteria:** two seeded profiles produce visibly different personal layers in Ledgerly; Settings has "Clear my usage data" and "Turn off personalization".

**Rollback:** revert; layout falls back to registry order.

---

## Step 7 — Voice input (P1)

**Model tier:** default · **Depends on:** S5 · **Parallel with:** S8 · **Priority:** P1
**Touches only:** `packages/morph/src/react/VoiceButton.tsx`, its test, one mount line in Ledgerly

**Context brief.** The runtime's assistant panel owns the text input; read `plans/runtime-notes.md` for how to submit text to it programmatically. If it offers no hook, fill the input element and dispatch submit.

**Tasks**
1. Mic button using `window.SpeechRecognition || window.webkitSpeechRecognition`, `lang = "en-IN"`, interim text shown, final text submitted. Hidden when unsupported. Visible listening state; Esc stops.
2. No Whisper.

**Verification:** test that the button is absent when the API is undefined; manual check in Chrome.

**Exit criteria:** spoken demo intent #1 produces the workspace in Chrome.

**Rollback:** revert.

---

## Step 8 — Peer interoperability

**Model tier:** default · **Depends on:** S5 · **Parallel with:** S7 · **Priority:** P0
**Touches only:** `apps/ledgerly/public/agent-manifest.json` (linking, `allowed_peers`), `apps/ledgerly/public/links.json`, `apps/ledgerly/public/ledgerly.hocon` (`tools` list), `apps/ledgerly/src/morph/bridge-actions.ts` → built to `bridge/bridge-actions.js` (follow `vendor/agentify-website/references/linking.md`), `apps/ledgerly/src/morph/catalog.ts` + `registry.ts` (one `peer_result` component), docs

**Context brief.** Spec §3.2: a caller loads a peer's *network* into its own browser; per the reference README, a peer's shared reads run in a hidden frame on the peer, shared writes open the peer's own window. Cross-site component rendering is out of scope. Ledgerly data is mock, but treat it like real finance data: share only aggregated reads.

**Tasks**
1. **Inbound:** share only aggregated read actions (e.g. monthly totals by category) in `bridge-actions` with explicit `callerOrigins`. **Ask the user** before setting `callerOrigins` to `"*"`. No writes shared.
2. **Outbound:** serve a Marrow Point example locally on :8081 (or pick a live peer from https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md); add to `allowed_peers` and the agent's `tools`; show the consent card. Display returned text in a generic `peer_result` component (data only).
3. After S10, **ask the user** before opening a PR that adds Ledgerly to the reference repo's `docs/agentic_websites.md` (outward-facing).

**Verification**
```
# inbound: how any other site sees Ledgerly
node vendor/agentify-website/scripts/serve_site.mjs apps/ledgerly/dist --port 8090
node vendor/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8090/ledgerly
# outbound: the partner is callable from Ledgerly's origin
node vendor/agentify-website/scripts/serve_site.mjs <partner_dir> --port 8081 --open-as localhost
node vendor/agentify-website/scripts/check_partner.mjs http://localhost:8081/<partner_network> --origin http://127.0.0.1:8090
```

**Exit criteria:** both directions demonstrated locally on two origins.

**Rollback:** remove peer entries.

---

## Step 9 — `morph analyze` CLI (P1, shareable tool)

**Model tier:** default · **Depends on:** S3 · **Parallel with:** S4, S5, S6 · **Priority:** P1
**Touches only:** `packages/morph-cli/**`

**Context brief.** Counts toward "Potential Impact: tools shared with the community". It **proposes**, a human approves. React + TS projects only.

**Tasks**
1. `npx morph analyze <src> --out <dir>`: TypeScript compiler API lists exported React components and their props types.
2. Props types → JSON Schema: hand-rolled for primitives, literal unions, arrays, simple objects; anything else becomes `{}` with a `// REVIEW` note and a `// ponytail:` ceiling comment.
3. Optional LLM pass (key from env var, never written to output) drafts `description` and guesses `layer`; without a key, leave TODOs.
4. Write `<out>/morph.suggestions.ts` with `register(...)` calls marked `// REVIEW`. Refuse to overwrite an existing file.
5. Test on `apps/ledgerly/src/components`: output type-checks and covers all 10 components.

**Verification:** `npx morph analyze apps/ledgerly/src/components --out tmp` then `npx tsc --noEmit tmp/morph.suggestions.ts`

**Exit criteria:** generated file type-checks; README section with a screenshot.

**Rollback:** drop the package.

---

## Step 10 — Deploy and harden

**Model tier:** default · **Depends on:** S5, S6, S8 (plus S7, S9 if landed) · **Priority:** P0

**Context brief.** Submission needs a **public HTTPS URL** serving the manifest, network JSON, runtime and UI, with CORS on public agent files (spec §3.3/§3.4). Static hosting is enough.

**Tasks**
1. **Ask the user** which host (Vercel / Netlify / Cloudflare Pages) — account creation and sign-in are theirs. Deploy `apps/ledgerly/dist`. Headers: `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `*.network.json`, `links.json`, `.well-known/**`, `bridge/**`; restrictive CSP that still allows the chosen LLM router origins, including the `runtime/sandbox-worker.js` header rule from `references/bundle_and_hosting.md` (recorded in `plans/runtime-notes.md`); HTTPS only.
2. Pull the reference repo again; if the runtime or spec changed, update `vendor/` and `public/runtime/` (record new SHA) and re-run all checks. Check the reference README's "Testing" section: if a submission validation script has been added, run it against the prod URL and fix every ERROR.
3. `check_partner.mjs https://<prod>/ledgerly` from another origin.
4. Fresh-browser test: no key → clear setup error; with key → 3 intents work; clear/disable personalization works; confirm dialog fires.
5. Security pass: no keys in bundle (`grep` the `dist/`), minimal third-party scripts, BYOK profile deletable.
6. Update `BASELINE.md` with final before/after click counts.

**Verification:** `check_partner` exits 0 against prod; checklist ticked in the PR description.

**Exit criteria:** public URL stable; tag `v1.0-submission`.

**Rollback:** redeploy the previous tag.

---

## Step 11 — Submission package

**Model tier:** default · **Depends on:** S10 · **Priority:** P0

**Tasks**
1. README: problem (bloated back-office UIs for small businesses), what Morph is, architecture diagram (registry → site actions → nsDeploy runtime → workspace), spec-mapping table (each requirement → file), "add Morph to your site in 5 steps", privacy/safety section, metrics.
2. Screenshots: classic vs Morph workspace; two personalized dashboards; consent card; confirm dialog.
3. **Video ≤ 2:00, narrated by the user (not AI-generated), public on YouTube, no copyrighted music or third-party trademarks.** Script:
   - 0:00–0:15 problem + baseline click count
   - 0:15–0:55 intent #1 by voice (or typed if S7 cut) → workspace assembles → download
   - 0:55–1:20 two users, two dashboards; pin/hide
   - 1:20–1:40 irreversible action confirm + another agentic site calling Ledgerly
   - 1:40–2:00 SDK in 3 lines + `morph analyze` (if landed) + closing line
4. Devpost text: features, mapping to the 4 judging criteria, Otari account email + one-sentence feedback if Otari was used.
5. The user submits by **Jan 10** (one-day buffer).

**Exit criteria:** Devpost submission confirmed by the user.

---

## 6. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Vendored runtime API differs from the pizza example | Med | S1 writes `runtime-notes.md` from the real code; S3/S5 defer to it |
| Vite bundling breaks shared store between React and `site-actions.js` | Med | Decision 10 + S5 task 8 check, with `window.LedgerlyMorph` fallback |
| Small model composes poorly | Med | ≤6 widgets, sharp `description`s, examples in instructions; test a stronger model via BYOK; state the model used in the video |
| Reference repo changes spec/validator late | Med | Re-pull in S10; spec 0.2 and 0.3 both accepted |
| Personalization invisible in a 2-min video | High | `seedDemoHistory` profiles (S6) |
| Scope creep | High | Cut list in §1; freeze Jan 8 |

## 7. Plan mutation protocol

- **Split** a step whose PR exceeds ~600 changed lines into S<N>a / S<N>b with the same dependencies.
- **Skip** P1 steps (7, 9) without asking if the calendar slips past their week; record it in the log.
- **Insert** a step only with explicit dependency edges; update §2 and §3.
- **Fallback:** if S5 cannot pass `check:network` by Dec 27, ship the agentify-website skill's standard assistant on Ledgerly and keep Morph's layout as the UI layer.
- Log every mutation below.

### Mutation log
- 2026-12-07 — Adversarial review applied: polymorphic `compose_workspace` replaced by per-component `show_*` actions (runtime schema subset); all data writes `irreversible` (runtime only confirms those); runtime copied into `public/runtime`; whole skill vendored incl. `templates/`; JSX-free catalog + fixed-name Vite entries; build order fixed; SDK deps hoisted to S3; S8 bridge sharing gated on user consent; S4/S8/S10 checks made runnable.
- 2026-12-09 — S4/S6: pins and hides live only in layout prefs (`createLayoutPrefs`, localStorage), not in the RankProvider; the S6 engine only scores usage, so clearing usage never drops pins. Reorder = ↑/↓ among pinned widgets. Personal widgets render with their `propsSchema` `default` values (S5 catalog must set defaults). `seedDemoHistory(profile)` became generic `demoHistory(weights)`; S5 defines the "owner"/"accountant" weights. Stacked PR #4 was auto-closed when #3's branch was deleted; replaced by #5 (don't stack PRs on auto-deleted branches).
