// Copy the vendored browser runtime, unchanged, to public/runtime (the skill says: copy, never edit).
import { cp, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const from = fileURLToPath(new URL("../../../vendor/agentify-website/runtime/", import.meta.url));
const to = fileURLToPath(new URL("../public/runtime/", import.meta.url));
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });
console.log(`Runtime copied to ${to}`);
