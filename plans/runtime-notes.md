# Runtime notes (from vendored code, not docs)

Source: `vendor/agentify-website/` at commit in `VENDORED_FROM.txt` (e648b7e…, 2026-12-07). Re-check after any re-vendor. Line refs are to that commit.

## Action registration — `runtime/actions.js`

- `ActionRegistry.register(scope, definition)` (l.70). Definition fields: `name` (`/^[A-Za-z][\w-]{0,79}$/`), `description` (required), `inputSchema` (object schema, required), `outputSchema?`, `effect` = `read|write|irreversible` (**default `write`**), `availability` = `local-only|bridge|top-level` (leave default `local-only`; only local-only become `website_*` tools), `callerOrigins` (exact origins or `"*"`), `timeoutMs` 100–300000 (default 180000), `confirmsInWindow`, `execute(args, {requestId, signal})`.
- Definition is passed through `cloneData` (JSON round-trip, ≤64 KB, rejects `__proto__`/`prototype`/`constructor` keys), so it must be JSON-safe apart from `execute`.
- Duplicate name → throws.
- `execute` result also goes through `cloneData`: must be JSON, ≤64 KB, never `undefined`. A thrown error ⇒ receipt status `unknown` ("may have happened, do not retry"). Refuse with `{ok:false, reason, field}` instead.

### Schema subset — `checkSchema` (l.16–33)
Allowed keywords: `type, properties, required, additionalProperties, items, enum, minimum, maximum, minLength, maxLength, minItems, maxItems, format, title, description, default` and `x-*`.
- `type` required on every node: `object|array|string|integer|number|boolean`. No type unions, no `null`.
- Object: `properties` required (plain object); `additionalProperties` must be absent or `false`; `required` ⊆ properties.
- `format`: only `date` (`YYYY-MM-DD`, real date) or `email`.
- Depth ≤ 8. Top-level `inputSchema` must be `type: "object"`.
- **No** `pattern`, `oneOf`, `anyOf`, `allOf`, `$ref`, `const`, `nullable`.
- `validateData(schema, value)` exported: throws `Invalid <path>` / `Missing <path>.<key>` / `Unexpected <path>.<key>`. Extra keys always rejected. Defaults are *not* applied.
- Exported from `runtime/actions.js`: `plain, cloneData, checkSchema, validateData, ActionRegistry`. Pure (no DOM), so the Morph SDK can import `checkSchema`/`validateData` directly.

## Which actions ask the user — `runtime/index.js` l.85–103, `templates/site.js`
- With `manifest.actions.agentTools` set (direct `website_*` tools): **only `irreversible` asks first. `read` and `write` run immediately.** Chat forms/buttons (CRUSE) are always reviewed.
- ⇒ Plan Decision 9 holds: every data change is `irreversible`; UI-only Morph actions are `read`.

## Loading the actions module — `runtime/action-transport.js` l.12–22
- `manifest.actions.version` must be `1`.
- Loads `manifest.actions.module` **and** every path in `manifest.actions.modules` (array) via dynamic `import()` of a **same-origin** URL resolved against the site base. Each must export `registerActions(actions)`; may be async (awaited).
- `build_network.mjs` l.816: errors if neither `actions.module` nor `actions.modules` is set when instructions use `website_*` tools.
- Instructions mentioning `website_<x>` require `<x>` in `actions.agentTools` (build error, l.829). Don't list `website_*` in hocon `tools` (l.613).

## Alternative registration path — `boot()` return value (`runtime/index.js` l.114)
`boot()` returns `{ engine, trace, actions: { register(definition), refreshHostForms() } }`. The page can register more local actions after boot. **Candidate for Morph `show_*` actions** if the Vite-entry shared-chunk approach (Decision 10) is awkward: the React app boots the runtime and registers from the same JS instances. `actions.module` must still exist for the build check — it can register the store's data actions only. Decide in S5.

## Boot / mounting — `templates/site.js`
- `boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl })`; runtime imported as `./runtime/index.js` relative to `site.js`.
- Default `sandboxWorkerUrl` = `/runtime/sandbox-worker.js` (`engine.js` l.115).
- Hooks on `booted.engine`: `onActionConfirm(items) → Promise<boolean>` (items: `{action, description, origin, effect, arguments}`), `onConsent(info) → "allow"|"always"|"decline"`.
- `AssistantMount.GREETING`, `DIALOGS[action] = {title, sentence, confirm, decline}`, `reviewDetails(action, args) → details | {refusal}`.
- Page must keep working if boot fails.
- `window.__nsweb = { engine, trace }` exposed for debugging/e2e.
- Chat input `#ns-input`, send button `#ns-send` (`runtime/ui.js` l.516–517). No public submit API: voice (S7) sets `#ns-input.value` and clicks `#ns-send`.

## CRUSE (FYI, not used by Morph MVP)
The runtime has a built-in `render_cruse` tool producing `version:1` cruse-ui components (forms, tables, action buttons) *inside the chat*, validated by `validatePresentation`. Morph renders into the *page* instead. Mention the contrast in the README.

## Hosting — `references/bundle_and_hosting.md` l.268–328
- `Access-Control-Allow-Origin: *` on: `agent-manifest.json`, `<network>.network.json`, `links.json`, `agent-mcp.json`, `.well-known/<protocol>.json`, `.well-known/<protocol>-agent.json`. Not on business endpoints.
- `runtime/sandbox-worker.js` needs `Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`.
- No `X-Frame-Options`/`frame-ancestors` on `bridge/` (loaded in hidden frames by callers).
- Page CSP (optional, spec SHOULD): allow LLM router in `connect-src`, partners in `connect-src` + `frame-src`; Trusted Types policy name `agentify-website`.
- Netlify-style `_headers` example at l.281–298.
- `serve_site.mjs` already sends these headers locally.

## Local key safety
On `localhost`/`127.0.0.1`/`[::1]` the runtime mirrors the BYOK key into a cookie readable by any local site. Use a low-limit key; delete saved setup after testing.

## Skill's own tests
`templates/tests/*.test.mjs` use `node --test` with DOM stubs and a scripted model. S5 may adapt them for Ledgerly (run with `node --test`, separate from Vitest).
