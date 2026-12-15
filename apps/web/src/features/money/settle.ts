// Close week for one tech on web (F5, B102): the confirm step's words, the phone's approved
// Confirm settlement words (B89), and what Confirm does. One Idempotency-Key per confirm step,
// so Try again never makes two settlements.
// Spec: agent-os/specs/2026-12-15-0715-web-money
import {
  type ApiResult,
  type Cents,
  closeSettlement,
  formatMoney,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { t } from "../../i18n";
import { techName } from "./money";

export type SettleDialog = { title: string; body: string; confirm: string; cancel: string };

/** Below 0 the tech owes and the owner receives; above 0 the business pays the tech. */
export function settleDialog(tech: {
  techName: string | null;
  balanceCents: number;
}): SettleDialog {
  const amount = formatMoney(Math.abs(tech.balanceCents) as Cents);
  const name = techName(tech.techName);
  // The step only opens for a balance not 0 (Close week and Settle up hide at 0).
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

/** One confirm step's Close week. `call` is `api.call`, `reload` reads the page's money again. */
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
      // Nothing was sent, so nothing to undo: the next confirm step gets a new flow and key.
    },
  };
}
