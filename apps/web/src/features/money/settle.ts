// Settle up for one tech on web (F5, B102): the confirm step's words, the phone's approved
// Confirm settlement words (B89), and what Confirm does. One Idempotency-Key per confirm step,
// so Try again never makes two settlements.
// Spec: agent-os/specs/2026-12-15-0715-web-money
import {
  type ApiResult,
  type Cents,
  closeSettlement,
  firstNameOf,
  formatMoney,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { isNetworkFailure } from "../ui";

export type SettleDialog = {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  /** The new look says the amount in the title, so the button has only who paid, and a line says what it does. */
  shortConfirm: string;
  hint: string;
  /** Once it is settled: "You and Dani are square". */
  square: string;
};

/** "Dani", or the whole "Removed person". */
const firstOf = (techName: string | null) => firstNameOf(techName) || personName(techName);

/** Below 0 the tech owes and the owner receives; above 0 the business pays the tech. */
export function settleDialog(tech: {
  techName: string | null;
  balanceCents: number;
}): SettleDialog {
  const amount = formatMoney(Math.abs(tech.balanceCents) as Cents);
  const name = personName(tech.techName);
  // The step only opens for a balance not 0 (Settle up hides at 0).
  const side = settleSide(tech.balanceCents) ?? "paid";
  const first = firstOf(tech.techName);
  return {
    title: t(`money.settle.${side}.title`, { first, amount }),
    body: t(`money.settle.${side}.body`, { name }),
    confirm: t(`money.settle.${side}.confirm`, { first, amount }),
    cancel: t("money.settle.cancel"),
    shortConfirm: t(`money.settle.${side}.short`, { first }),
    hint: t(`money.settle.${side}.hint`, { first }),
    square: t("money.settle.square", { first }),
  };
}

export type SettleOutcome =
  | { kind: "settled" }
  | { kind: "already_settled"; text: string }
  /** The live balance is not the amount seen: nothing was settled. */
  | { kind: "balance_changed"; text: string }
  /** No answer came: it may be settled. */
  | { kind: "unsure"; text: string }
  | { kind: "failed"; text: string };

type SettleInput = {
  body: { businessId: string; techId: string; seenBalanceCents: number };
  idempotencyKey: string;
};

/** One confirm step's Settle up. `call` is `api.call`, `reload` reads the page's money again. */
export function settleFlow(options: {
  businessId: string;
  techId: string;
  techName: string | null;
  /** What the person sees now. Fixed here, so the words, the body and the key always match. */
  balanceCents: number;
  call: (
    route: typeof closeSettlement,
    input: SettleInput,
  ) => Promise<ApiResult<{ settlement: Settlement }>>;
  newKey: () => string;
  reload: () => Promise<void>;
}) {
  const { businessId, techId, techName, balanceCents, call, newKey, reload } = options;
  const body = { businessId, techId, seenBalanceCents: balanceCents };
  let key: string | null = null;
  /** The server may have settled although we saw a failure: read again, but let no one wait for it. */
  const failed = (code: string | null): SettleOutcome => {
    void reload().catch(() => undefined);
    return isNetworkFailure(code)
      ? { kind: "unsure", text: t("ui.noAnswer") }
      : { kind: "failed", text: t("money.settle.failed") };
  };
  return {
    words: settleDialog({ techName, balanceCents }),
    async confirm(): Promise<SettleOutcome> {
      key ??= newKey();
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call(closeSettlement, { body, idempotencyKey: key });
      } catch {
        // No answer (e.g. no network): keep the key so Try again can't make a second settlement.
        return failed(null);
      }
      if (answer.ok) {
        await reload();
        return { kind: "settled" };
      }
      if (answer.error.code === "nothing_to_settle") {
        await reload();
        return { kind: "already_settled", text: t("money.settle.already") };
      }
      if (answer.error.code === "balance_changed") {
        await reload();
        return { kind: "balance_changed", text: t("money.settle.changed") };
      }
      return failed(answer.error.code);
    },
    cancel(): void {
      // Nothing was sent, so nothing to undo: the next confirm step gets a new flow and key.
    },
  };
}
