import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The agent runtime imports "./site-actions.js" (agent-manifest.json actions.module). It must
// share module instances (store, Morph registry) with the page, so it is a second entry of
// this same build, with a fixed name and its exports kept (plan Decision 10).
const ACTIONS_ENTRY = "src/morph/site-actions.ts";

/** In dev, serve /site-actions.js from the source entry so Vite's module graph is shared. */
const devActionsModule = (): Plugin => ({
  name: "ledgerly-dev-site-actions",
  configureServer(server) {
    server.middlewares.use((req: { url?: string }, _res: unknown, next: () => void) => {
      if (req.url?.split("?")[0] === "/site-actions.js") req.url = `/${ACTIONS_ENTRY}`;
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), devActionsModule()],
  build: {
    rollupOptions: {
      input: { main: "index.html", "site-actions": ACTIONS_ENTRY },
      preserveEntrySignatures: "exports-only",
      output: { entryFileNames: chunk => (chunk.name === "site-actions" ? "site-actions.js" : "assets/[name]-[hash].js") },
    },
  },
});
