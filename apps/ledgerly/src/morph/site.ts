// Mounts the assistant. Adapted from vendor/agentify-website/templates/site.js (Apache-2.0):
// same boot, review, consent and focus logic; Ledgerly's GREETING, DIALOGS and reviewDetails.
// Differences: TypeScript; start() is called by the page after React renders the mount
// (not at import); the site base is the page's base URL, since Vite moves this module.
import { store, type Category } from "../store";
import { inr } from "../components/ui";

type Item = { action: string; description?: string; origin: string; effect: string; arguments: any };
type Content = { title: string; sentence: string; confirm: string; decline: string; details: Record<string, unknown>; refusal?: string; exact: string };

export class AssistantMount {
  static GREETING = "Tell me what you need — such as this month's spending against last month, the GST you owe, or which budgets are over — and I'll lay it out on your dashboard.";

  static DIALOGS: Record<string, { title: string; sentence: string; confirm: string; decline: string }> = {
    create_invoice: { title: "Create this invoice?", sentence: "Ledgerly will add this unpaid invoice to your books.", confirm: "Create the invoice", decline: "Don't create it" },
    mark_invoice_paid: { title: "Mark this invoice paid?", sentence: "Ledgerly will record this invoice as paid in full. It no longer counts as outstanding.", confirm: "Mark it paid", decline: "Keep it unpaid" },
    set_budget: { title: "Change this budget?", sentence: "Ledgerly will use the new monthly budget from now on.", confirm: "Change the budget", decline: "Keep the old budget" },
  };

  static engine: any = null;
  static defaultReview: (items: Item[]) => Promise<boolean>;
  static defaultConsent: (info: unknown) => Promise<string>;
  static started = false;

  /** Boot the runtime in #agent-app. The page keeps working when this fails. */
  static async start() {
    if (AssistantMount.started) return AssistantMount.engine;
    AssistantMount.started = true;
    const status = document.querySelector("#assistant-status")!;
    const siteBase = new URL("./", document.baseURI).href;
    try {
      const { boot } = await import(/* @vite-ignore */ new URL("runtime/index.js", siteBase).href);
      const booted = await boot("#agent-app", { originUrl: siteBase, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      status.textContent = needsKey ? "The assistant needs your AI provider key. Add it in AI model settings below." : "Assistant connected to this page.";
      if (!needsKey) AssistantMount.greet();
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static async review(items: Item[]): Promise<boolean> {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise<boolean>(resolve => AssistantMount.openDialog(content, resolve));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info: unknown) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector<HTMLElement>(".ns-consent-title") : null;
    if (!card || !title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent ?? "");
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  /** What the dialog says for one action: plain data, so tests can check it. */
  static dialogContent(item: Item): Content {
    let details: Record<string, unknown> = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal as string | undefined,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /** Readable details from the store's own read-only checks; {refusal} when the check refuses. */
  static reviewDetails(action: string, args: any): Record<string, unknown> {
    if (action === "create_invoice") {
      const c = store.checkInvoiceDraft(args);
      if (!c.ok) return { refusal: c.reason };
      return { Customer: c.customer, "Amount before GST": inr(c.amount), [`GST (${c.gstRate}%)`]: inr(c.gst), Total: inr(c.total), "Issue date": c.issueDate, "Due date": c.dueDate };
    }
    if (action === "mark_invoice_paid") {
      const c = store.checkMarkPaid(args.id, args.expectedVersion);
      if (!c.ok) return { refusal: c.reason };
      return { Invoice: c.invoice.number, Customer: c.invoice.customer, Total: inr(c.invoice.total), "Was due": c.invoice.dueDate, Status: c.invoice.status };
    }
    if (action === "set_budget") {
      const c = store.checkBudget(args.category as Category, args.amount);
      if (!c.ok) return { refusal: c.reason };
      return { Category: c.category, "Current budget": inr(c.current), "New budget": inr(c.amount) };
    }
    return {};
  }

  static openDialog(content: Content, resolve: (ok: boolean) => void) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", () => dialog.close("confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", () => dialog.close("decline"));
    dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "confirm"); });
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector<HTMLElement>("#ns-input")?.focus();
    }
  }
}
