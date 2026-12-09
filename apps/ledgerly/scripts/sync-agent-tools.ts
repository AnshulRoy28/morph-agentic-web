// Write manifest actions.agentTools from the catalog, so the tool list can never drift from
// what Morph registers (plan invariant 4). Run with tsx.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createMorph } from "@morph/sdk";
import { registerCatalog } from "../src/morph/catalog";

const file = fileURLToPath(new URL("../public/agent-manifest.json", import.meta.url));
const manifest = JSON.parse(await readFile(file, "utf8"));
const names = registerCatalog(createMorph(), () => () => null).agentToolNames();
manifest.actions.agentTools = names;
await writeFile(file, JSON.stringify(manifest, null, 2) + "\n");
console.log(`agentTools: ${names.length} (${names.join(", ")})`);
