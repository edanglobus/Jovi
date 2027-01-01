// The words of a saved move, photo or close that the API refused (F15), on Today until it is dismissed.
// Specs: agent-os/specs/2026-12-14-2020-tech-offline, agent-os/specs/2026-12-26-0500-phone-owner-close
import { type Cents, formatMoney } from "@jovi/shared";
import { errorMessage, t } from "../../i18n";
import { type SavedAction, savedMoney } from "./close-outbox";

/** Which move, photo or close it was, and why the API refused it. */
export function notSentText(action: SavedAction, userId: string | null): string {
  const reason = reasonText(action, userId);
  if (action.kind === "photo") return t("outbox.photoNotSent", { reason });
  if (action.kind === "move") {
    return t("outbox.moveNotSent", {
      status: t(`status.${action.body.status}`),
      reason,
    });
  }
  const money = savedMoney(action.body);
  const what = money
    ? t("close.savedMoneyShort", {
        method: t(`close.method.${money.method}`),
        amount: formatMoney(money.amountCents as Cents),
      })
    : t(action.body.result === "not_paid" ? "close.notPaid" : "close.canceledTitle");
  return t("outbox.notSent", { what, reason });
}

export function reasonText({ notSent, body }: SavedAction, userId: string | null): string {
  if (!notSent) return "";
  // An owner closed a tech's job (B522): it never was theirs.
  const isAnothers = body.techId !== undefined && body.techId !== userId;
  if (notSent.code === "job_tech_changed" && isAnothers) return t("outbox.anotherTech");
  return errorMessage(notSent);
}
