// What Ledgerly tells Morph and the agent: every composable component (id, model-facing
// words, props schema) and every data action. JSX-free (plan Decision 11), so Node scripts
// can import it. registry.ts binds these ids to React renderers.
import type { ComponentDef, DataActionDef, JSONSchema, Morph } from "@morph/sdk";
import { store, CATEGORIES, GST_RATES, REPORT_KINDS, quarterOf, type Category, type InvoiceStatus, type ReportKind } from "../store";

const months = store.months();
const quarters = store.quarters();
const previousMonth = months.at(-2)!;
const currentQuarter = quarterOf(store.currentMonth);

type Props = Record<string, JSONSchema>;
const obj = (properties: Props, required: string[] = []): JSONSchema =>
  ({ type: "object", properties, additionalProperties: false, ...(required.length ? { required } : {}) });
const month = (description: string, dflt = store.currentMonth): JSONSchema => ({ type: "string", enum: [...months], default: dflt, description });
const quarter: JSONSchema = { type: "string", enum: [...quarters], default: currentQuarter, description: 'Indian financial-year quarter, such as "2026-27-Q3" (Oct–Dec 2026).' };
const category: JSONSchema = { type: "string", enum: [...CATEGORIES], description: "Expense category." };
const status: JSONSchema = { type: "string", enum: ["paid", "unpaid", "overdue"], description: '"unpaid" also includes overdue invoices.' };

export type CatalogEntry = Omit<ComponentDef, "render">;

export const COMPONENTS: CatalogEntry[] = [
  { id: "expense_summary", layer: "personal", title: "Expense summary", description: "Total spend for one month, with the count and top category.", propsSchema: obj({ month: month("Month to summarise.") }) },
  { id: "month_comparison", layer: "personal", title: "Month comparison", description: "Total spend of month a against month b, with the change in rupees and percent.", propsSchema: obj({ a: month("The month to compare."), b: month("The month to compare against.", previousMonth) }) },
  { id: "category_breakdown", layer: "personal", title: "Spend by category", description: "Bar chart of one month's spend by category, with shares.", propsSchema: obj({ month: month("Month to break down.") }) },
  { id: "expense_table", layer: "ondemand", title: "Expense list", description: "Every expense in one month (date, category, vendor, note, amount), optionally one category only. Use it to show where money went.", propsSchema: obj({ month: month("Month to list."), category }) },
  { id: "budget_tracker", layer: "personal", title: "Budgets", description: "Spent against budget for every category in one month, flagging categories over budget.", propsSchema: obj({ month: month("Month to track.") }) },
  { id: "invoice_list", layer: "personal", title: "Invoices", description: "Invoices with status and outstanding total, with a Mark paid button on each unpaid one.", propsSchema: obj({ status: { ...status, default: "unpaid" } }) },
  { id: "invoice_form", layer: "ondemand", title: "New invoice form", description: "A form where the user types a new invoice themselves.", propsSchema: obj({}) },
  { id: "gst_summary", layer: "personal", title: "GST summary", description: "Output tax, input tax credit, net GST payable and the due date for one quarter.", propsSchema: obj({ quarter }) },
  { id: "vendor_list", layer: "personal", title: "Vendors", description: "Every vendor with GSTIN, category, last payment and 12-month spend.", propsSchema: obj({}) },
  { id: "report_download", layer: "ondemand", title: "Report download", description: "A button that downloads a CSV report when the user presses it. kind expenses or invoices takes a month as period; kind gst takes a quarter.", propsSchema: obj({ kind: { type: "string", enum: [...REPORT_KINDS], default: "expenses", description: "Report type." }, period: { type: "string", enum: [...months, ...quarters], default: store.currentMonth, description: 'A month "YYYY-MM" for expenses or invoices, a quarter "YYYY-YY-Qn" for gst.' } }) },
];

const read = (name: string, description: string, inputSchema: JSONSchema, execute: (a: any) => unknown): DataActionDef => ({ name, description, effect: "read", inputSchema, execute });
const monthEnd = (m: string) => { const [y, mm] = m.split("-").map(Number); return new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); };

export const DATA_ACTIONS: DataActionDef[] = [
  read("get_context", "Today's date, the current and previous month, the current GST quarter, every month and quarter with data, expense categories, and the data version. Call it first in every turn that mentions a month, quarter or 'this/last'.", obj({}),
    () => ({ ok: true, today: store.today, currentMonth: store.currentMonth, previousMonth, currentQuarter, months, quarters, categories: [...CATEGORIES], version: store.getVersion() })),
  read("summarize_expenses", "Total, count and per-category amounts for one month. A current month is partial (so far).", obj({ month: month("Month.") }, ["month"]), a => store.summarizeExpenses(a)),
  read("compare_months", "Totals of months a and b, difference (a − b) and changePct = (a − b) / b × 100.", obj({ a: month("Month a."), b: month("Month b.", previousMonth) }, ["a", "b"]), a => store.compareMonths(a)),
  read("get_expenses", "Every expense in one month, optionally one category, with the total.", obj({ month: month("Month."), category }, ["month"]),
    (a: { month: string; category?: Category }) => store.getExpenses({ from: `${a.month}-01`, to: monthEnd(a.month), category: a.category })),
  read("get_budgets", "Budget, spent, remaining and over-budget flag per category for one month.", obj({ month: month("Month.") }, ["month"]), a => store.getBudgets(a)),
  read("list_invoices", "Invoices (newest first) with id, number, customer, dates, total, status, the outstanding total and the data version. Optional status filter.", obj({ status }),
    (a: { status?: InvoiceStatus }) => store.listInvoices(a)),
  read("get_gst_summary", "Output tax, input tax credit, net GST payable and due date for one quarter.", obj({ quarter }, ["quarter"]), a => store.getGstSummary(a)),
  read("list_vendors", "Every vendor with GSTIN, category, last payment date and 12-month spend.", obj({}), () => store.listVendors()),
  read("export_report", "Download a CSV report to the user's computer now. Changes no data. kind expenses or invoices takes a month as period; gst takes a quarter. Prefer show_report_download when the user wants a button.",
    obj({ kind: { type: "string", enum: [...REPORT_KINDS] }, period: { type: "string", enum: [...months, ...quarters] } }, ["kind", "period"]),
    (a: { kind: ReportKind; period: string }) => store.exportReport(a)),
  { name: "create_invoice", effect: "irreversible", description: "Create a new unpaid invoice dated today. Ask the user for the customer, amount before GST and due date first. The browser asks the user to confirm. Returns the invoice with its number.",
    inputSchema: obj({ customer: { type: "string", minLength: 1, maxLength: 80, description: "Customer name." }, amount: { type: "integer", minimum: 1, maximum: 100000000, description: "Amount before GST, whole rupees." }, gstRate: { type: "integer", enum: [...GST_RATES], description: "GST rate in percent; usually 18." }, dueDate: { type: "string", format: "date", description: "Due date YYYY-MM-DD, on or after today." } }, ["customer", "amount", "gstRate", "dueDate"]),
    execute: a => store.createInvoice(a) },
  { name: "mark_invoice_paid", effect: "irreversible", description: "Mark one invoice paid. In the same turn first call website_list_invoices for the invoice id and the current version. The browser asks the user to confirm. The site refuses a stale expectedVersion.",
    inputSchema: obj({ id: { type: "string", minLength: 1, maxLength: 20, description: "Invoice id from website_list_invoices, such as i12 (not the INV- number)." }, expectedVersion: { type: "integer", minimum: 0, description: "version from website_list_invoices in this turn." } }, ["id", "expectedVersion"]),
    execute: a => store.markInvoicePaid(a.id, a.expectedVersion) },
  { name: "set_budget", effect: "irreversible", description: "Set the monthly budget for one category. The browser asks the user to confirm.",
    inputSchema: obj({ category, amount: { type: "integer", minimum: 0, maximum: 100000000, description: "Monthly budget, whole rupees." } }, ["category", "amount"]),
    execute: a => store.setBudget(a.category, a.amount) },
];

/** Register every catalog entry with a Morph instance; renderFor binds ids to a framework. */
export function registerCatalog(morph: Morph, renderFor: (id: string) => ComponentDef["render"]) {
  for (const c of COMPONENTS) morph.register({ ...c, render: renderFor(c.id) });
  for (const d of DATA_ACTIONS) morph.registerData(d);
  return morph;
}
