// The draft's form (B562): what is typed over the saved draft it started from, and its save.
import {
  checkPricedForm,
  codeOf,
  type Invoice,
  isBlankPricedLine,
  type PricedFormBody,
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

  /** Saves over the draft the typed text started from; "conflict" when someone else saved it since. */
  async function saveOver(base: Invoice, body: PricedFormBody): Promise<Invoice | "conflict"> {
    // The change may be this same save from before: it landed and only its answer got lost.
    const sameOrConflict = (now: Invoice) => (holdsBody(now, body) ? now : "conflict");
    const asRead = versionsOf(held).find((one) => one.id === base.id);
    if (asRead && asRead.updatedAt !== base.updatedAt) return sameOrConflict(asRead);
    try {
      return await editDraft(businessId, base, body);
    } catch (error) {
      if (codeOf(error) !== "invoice_changed") throw error;
      return sameOrConflict(await readVersion(businessId, base.id));
    }
  }

  /**
   * Saves what is typed: the saved draft, "conflict" when it changed since the typed text started, or
   * null when a field has a problem.
   */
  async function save(
    isAlive: () => boolean,
    show: (answer: Invoice) => Promise<void>,
  ): Promise<Invoice | "conflict" | null> {
    const now = text.typedNow();
    if (!now?.base) return null;
    const body = text.checked(now.form);
    if (!body) return null;
    const answer = await saveOver(now.base, body);
    if (!isAlive()) return null;
    if (answer === "conflict") return answer;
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
