// The draft's form (B562): what is typed over the saved draft it started from, and its save.
import {
  checkPricedForm,
  type Invoice,
  isBlankPricedLine,
  pricedAmountsChanged,
  pricedForm,
  pricedFormChanged,
} from "@jovi/shared";
import { useTypedForm } from "../../ui";
import { editDraft, readVersion } from "../api";
import { type HeldInvoice, holdsBody, versionsOf } from "../invoices";

export function useInvoiceDraft(businessId: string, held: HeldInvoice) {
  const text = useTypedForm({
    saved: versionsOf(held).find((one) => one.status === "draft") ?? null,
    formOf: pricedForm,
    isChanged: pricedFormChanged,
    check: checkPricedForm,
  });
  const { base, form, changed } = text;

  /**
   * Saves what is typed: the saved draft, "conflict" when it changed since the typed text started, or
   * null when a field has a problem. `editInvoice` can't check that, so the draft is read right before.
   */
  async function save(
    isAlive: () => boolean,
    show: (answer: Invoice) => Promise<void>,
  ): Promise<Invoice | "conflict" | null> {
    const now = text.typedNow();
    if (!now?.base) return null;
    const body = text.checked(now.form);
    if (!body) return null;
    const { id, updatedAt } = now.base;
    const saved = await readVersion(businessId, id);
    if (!isAlive()) return null;
    // The save before may have landed and only its answer got lost.
    const isSaved = holdsBody(saved, body);
    if (!isSaved && saved.updatedAt !== updatedAt) return "conflict";
    const answer = isSaved ? saved : await editDraft(businessId, id, body);
    await show(answer);
    if (!isAlive()) return null;
    text.landed(answer, now.form);
    return answer;
  }

  return {
    ...text,
    save,
    /** Something to bill: a blank line is dropped on save. */
    hasItems: form.lines.some((line) => !isBlankPricedLine(line)),
    /** The saved amounts don't fit the form. */
    amountsStale: changed && pricedAmountsChanged(form, base),
  };
}
