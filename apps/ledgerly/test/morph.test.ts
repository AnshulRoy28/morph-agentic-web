import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createMorph } from "@morph/sdk";
import { COMPONENTS, DATA_ACTIONS, registerCatalog } from "../src/morph/catalog";
import { AssistantMount } from "../src/morph/site";
import { store } from "../src/store";

const manifest = JSON.parse(readFileSync(new URL("../public/agent-manifest.json", import.meta.url), "utf8"));
const morph = registerCatalog(createMorph(), () => () => null);

describe("catalog", () => {
  it("manifest agentTools match what Morph registers (run prepare-agent if this fails)", () => {
    expect(manifest.actions.agentTools).toEqual(morph.agentToolNames());
  });

  it("every component prop has a default, so personal widgets render without the agent", () => {
    for (const c of COMPONENTS.filter(c => c.layer === "personal"))
      for (const [name, p] of Object.entries(c.propsSchema.properties ?? {}))
        expect((p as { default?: unknown }).default, `${c.id}.${name}`).toBeDefined();
  });

  it("only the three data-changing actions are irreversible, and each has a dialog", () => {
    const irreversible = DATA_ACTIONS.filter(d => d.effect === "irreversible").map(d => d.name).sort();
    expect(irreversible).toEqual(["create_invoice", "mark_invoice_paid", "set_budget"]);
    expect(Object.keys(AssistantMount.DIALOGS).sort()).toEqual(irreversible);
  });
});

describe("confirmation dialog", () => {
  const item = (action: string, args: unknown) => ({ action, origin: "http://x", effect: "irreversible", arguments: args });

  it("shows the invoice and refuses a stale version", () => {
    const { invoices, version } = store.listInvoices({ status: "unpaid" }) as any;
    const ok = AssistantMount.dialogContent(item("mark_invoice_paid", { id: invoices[0].id, expectedVersion: version }));
    expect(ok.refusal).toBeUndefined();
    expect(ok.details.Invoice).toBe(invoices[0].number);
    const stale = AssistantMount.dialogContent(item("mark_invoice_paid", { id: invoices[0].id, expectedVersion: version + 1 }));
    expect(stale.refusal).toBeTruthy();
  });

  it("refuses an invoice due before today, without changing anything", () => {
    const before = store.getVersion();
    const c = AssistantMount.dialogContent(item("create_invoice", { customer: "Acme", amount: 1000, gstRate: 18, dueDate: "2000-01-01" }));
    expect(c.refusal).toBeTruthy();
    expect(store.getVersion()).toBe(before);
  });

  it("shows GST and total for a valid draft", () => {
    const c = AssistantMount.dialogContent(item("create_invoice", { customer: "Acme", amount: 1000, gstRate: 18, dueDate: "2099-01-01" }));
    expect(c.refusal).toBeUndefined();
    expect(c.details.Customer).toBe("Acme");
    expect(Object.keys(c.details)).toContain("GST (18%)");
  });
});
