// The draft's form (B562): what is typed over the saved draft it started from, and its save.
import {
  checkPricedForm,
  type HeldInvoice,
  type Invoice,
  isBlankPricedLine,
  isPricedSaved,
  pricedAmountsChanged,
  pricedForm,
  pricedFormChanged,
  versionsOf,
} from "@jovi/shared";
import { useTypedForm } from "../../ui";
import { saveOver } from "../api";

export function useInvoiceDraft(businessId: string, held: HeldInvoice) {
  const text = useTypedForm({
    saved: versionsOf(held).find((one) => one.status === "draft") ?? null,
    formOf: pricedForm,
    isChanged: pricedFormChanged,
    check: checkPricedForm,
  });
  const { base, form, changed } = text;
  const typedBody = changed ? checkPricedForm(form) : null;

  /**
   * Saves what is typed: the saved draft, "conflict" when it changed since the typed text started, or
   * null when a field has a problem.
   */
  async function save(
    isAlive: () => boolean,
    show: (answer: Invoice) => Promise<void>,
    isAsTyped = false,
  ): Promise<Invoice | "conflict" | null> {
    const now = text.typedNow();
    if (!now?.base) return null;
    const body = text.checked(now.form);
    if (!body) return null;
    const { base: over } = now;
    const asRead = versionsOf(held).find((one) => one.id === over.id) ?? null;
    const answer = await saveOver(businessId, over, body, asRead);
    if (!isAlive()) return null;
    if (answer === "conflict") return answer;
    await show(answer);
    if (!isAlive()) return null;
    text.landed(answer, now.form, isAsTyped);
    return answer;
  }

  return {
    ...text,
    save,
    /** It can be saved as it is: no field has a problem. */
    isReady: typedBody?.ok === true,
    /** What is typed is saved already, said another way ("220" and "$220.00"). */
    isSaved: typedBody?.ok === true && isPricedSaved(typedBody.body, base),
    /** Something to bill: a blank line is dropped on save. */
    hasItems: form.lines.some((line) => !isBlankPricedLine(line)),
    /** The saved amounts don't fit the form. */
    amountsStale: changed && pricedAmountsChanged(form, base),
  };
}
