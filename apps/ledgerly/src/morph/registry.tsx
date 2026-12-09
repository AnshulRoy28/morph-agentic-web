// The one Morph instance for Ledgerly: catalog entries bound to React renderers, usage-based
// ranking, and layout prefs. The page (App.tsx) and the runtime's actions module
// (site-actions.ts) both import this module, so they share the instance (plan Decision 10).
import { createLayoutPrefs, createMorph, createPersonalizer, demoHistory } from "@morph/sdk";
import { defaultProps } from "@morph/sdk/react";
import type { ComponentType } from "react";
import * as F from "../components/features";
import { COMPONENTS, registerCatalog } from "./catalog";

const RENDERERS: Record<string, ComponentType<any>> = {
  expense_summary: F.ExpenseSummaryCard,
  month_comparison: F.MonthComparisonCard,
  category_breakdown: F.CategoryBreakdownChart,
  expense_table: F.ExpenseTable,
  budget_tracker: F.BudgetTracker,
  invoice_list: F.InvoiceList,
  invoice_form: F.InvoiceForm,
  gst_summary: F.GstSummaryCard,
  vendor_list: F.VendorList,
  report_download: F.ReportDownloadButton,
};

export const morph = registerCatalog(createMorph(), id => {
  const Comp = RENDERERS[id];
  if (!Comp) throw new Error(`No renderer for catalog component ${id}.`);
  // The runtime does not apply schema defaults, so fill them here: props the agent left out
  // fall back to the schema default (e.g. the current month).
  const defaults = defaultProps(COMPONENTS.find(c => c.id === id)!.propsSchema);
  return props => <Comp {...defaults} {...(props as object)} />;
});

export const usage = createPersonalizer();
export const layoutPrefs = createLayoutPrefs();
morph.setRankProvider(usage);

/** Demo personas for the video: three weeks of plausible usage. */
export const DEMO_PROFILES = {
  owner: { expense_summary: 8, month_comparison: 5, category_breakdown: 4, budget_tracker: 4, gst_summary: 3, invoice_list: 1, vendor_list: 1 },
  accountant: { invoice_list: 8, gst_summary: 6, vendor_list: 5, expense_summary: 2, budget_tracker: 1, month_comparison: 1, category_breakdown: 1 },
} as const;

export async function loadDemoProfile(profile: keyof typeof DEMO_PROFILES) {
  await usage.clear();
  await usage.seed(demoHistory(DEMO_PROFILES[profile]));
}
