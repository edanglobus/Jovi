// Close week for one tech (F5, B89): the Confirm settlement dialog's words and what Confirm does.
// One Idempotency-Key per dialog, so Try again never makes two settlements.
// Spec: agent-os/specs/2026-12-15-0630-owner-balances
import {
  type ApiResult,
  type Cents,
  closeSettlement,
  formatMoney,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { t } from "../../i18n";
import { techName } from "./owner-balances";

export type SettleDialog = { title: string; body: string; confirm: string; cancel: string };

/** Below 0 the tech owes and the owner receives; above 0 the business pays the tech. */
export function settleDialog(tech: {
  techName: string | null;
  balanceCents: number;
}): SettleDialog {
  const amount = formatMoney(Math.abs(tech.balanceCents) as Cents);
  const name = techName(tech.techName);
  // The dialog only opens for a balance not 0 (canCloseWeek); 0 reads as "paid".
  const side = settleSide(tech.balanceCents) ?? "paid";
  return {
    title: t(`money.settle.${side}.title`, { amount }),
    body: t(`money.settle.${side}.body`, { name }),
    confirm: t(`money.settle.${side}.confirm`),
    cancel: t("money.settle.cancel"),
  };
}

export type SettleOutcome =
  | { kind: "settled" }
  | { kind: "already_settled"; text: string }
  | { kind: "failed"; text: string };

type SettleInput = { body: { businessId: string; techId: string }; idempotencyKey: string };

/** One dialog's Close week. `call` is `api.call`, `reload` reads balances and lines again. */
export function settleFlow(options: {
  businessId: string;
  techId: string;
  call: (
    route: typeof closeSettlement,
    input: SettleInput,
  ) => Promise<ApiResult<{ settlement: Settlement }>>;
  newKey: () => string;
  reload: () => Promise<void>;
}) {
  const { businessId, techId, call, newKey, reload } = options;
  let key: string | null = null;
  return {
    async confirm(): Promise<SettleOutcome> {
      key ??= newKey();
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call(closeSettlement, { body: { businessId, techId }, idempotencyKey: key });
      } catch {
        // No answer (e.g. no network): keep the key so Try again can't make a second settlement.
        return { kind: "failed", text: t("money.settle.failed") };
      }
      if (answer.ok) {
        await reload();
        return { kind: "settled" };
      }
      if (answer.error.code === "nothing_to_settle") {
        await reload();
        return { kind: "already_settled", text: t("money.settle.already") };
      }
      return { kind: "failed", text: t("money.settle.failed") };
    },
    cancel(): void {
      // Nothing was sent, so nothing to undo: the next dialog gets a new flow and key.
    },
  };
}
