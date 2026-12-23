// Settling with a tech (F5, B89): the Confirm settlement dialog's words, what Confirm does, and the
// desk a page keeps for its dialogs (B381). One Idempotency-Key per dialog, so Try again never
// makes two settlements.
// Spec: agent-os/specs/2026-12-15-0630-owner-balances, 2026-12-23-1433-phone-money-v4
import {
  type ApiResult,
  type Cents,
  closeSettlement,
  formatMoney,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { personName, t } from "../../i18n";

export type SettleDialog = { title: string; body: string; confirm: string; cancel: string };

/** Below 0 the tech owes and the owner receives; above 0 the business pays the tech. */
export function settleDialog(tech: {
  techName: string | null;
  balanceCents: number;
}): SettleDialog {
  const amount = formatMoney(Math.abs(tech.balanceCents) as Cents);
  const name = personName(tech.techName);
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
  /** The live balance is not the amount seen: nothing was settled. */
  | { kind: "balance_changed"; text: string }
  | { kind: "failed"; text: string };

type SettleInput = {
  body: { businessId: string; techId: string; seenBalanceCents: number };
  idempotencyKey: string;
};

/** One dialog's Close week. `call` is `api.call`, `reload` reads balances and lines again. */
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
  return {
    words: settleDialog({ techName, balanceCents }),
    async confirm(): Promise<SettleOutcome> {
      key ??= newKey();
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call(closeSettlement, { body, idempotencyKey: key });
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
      if (answer.error.code === "balance_changed") {
        await reload();
        return { kind: "balance_changed", text: t("money.settle.changed") };
      }
      return { kind: "failed", text: t("money.settle.failed") };
    },
    cancel(): void {
      // Nothing was sent, so nothing to undo: the next dialog gets a new flow and key.
    },
  };
}

type Tech = { techId: string; techName: string | null; balanceCents: number };

/** One dialog, from Settle up to its answer. It lives on after Cancel while its call is out. */
type Settling = {
  tech: Tech;
  flow: ReturnType<typeof settleFlow>;
  sending: boolean;
  failed: string | null;
};

export type SettleDeskState = {
  dialog: { techId: string; words: SettleDialog; sending: boolean; failed: string | null } | null;
  /** The line over the rows: why the last Settle up didn't go through. */
  note: string | null;
};

/**
 * One business's Settle up: one open dialog, and answers that may come after it was closed. A late
 * answer never changes another tech's dialog. `onChange` runs after each change of `state()`.
 */
export function settleDesk(options: {
  businessId: string;
  call: Parameters<typeof settleFlow>[0]["call"];
  newKey: () => string;
  /** Reads the balances and that tech's lines again. */
  reload: (techId: string) => Promise<void>;
  haptic: (kind: "success") => void;
  onChange: () => void;
}) {
  const { businessId, call, newKey, reload, haptic, onChange } = options;
  let open: Settling | null = null;
  let note: string | null = null;
  /** Dialogs waiting for an answer, by tech. */
  const waiting = new Map<string, Settling>();

  const start = (tech: Tech): Settling => ({
    tech,
    flow: settleFlow({ businessId, ...tech, call, newKey, reload: () => reload(tech.techId) }),
    sending: false,
    failed: null,
  });

  function answered(settling: Settling, outcome: SettleOutcome) {
    if (open !== settling) {
      // They left thinking it was settled, so a refusal is told like a failure (as on the web).
      if (outcome.kind === "failed" || outcome.kind === "balance_changed") {
        note = t("money.settle.failedWith", { name: personName(settling.tech.techName) });
      }
      return;
    }
    if (outcome.kind === "failed") {
      // The dialog stays, with its key, for Try again.
      settling.failed = outcome.text;
      return;
    }
    open = null;
    if (outcome.kind === "settled") haptic("success");
    else note = outcome.text;
  }

  return {
    state: (): SettleDeskState => ({
      dialog: open && {
        techId: open.tech.techId,
        words: open.flow.words,
        sending: open.sending,
        failed: open.failed,
      },
      note,
    }),
    open(tech: Tech): void {
      // Still sending for this tech: show that dialog again, so one settle-up is never sent twice.
      open = waiting.get(tech.techId) ?? start(tech);
      note = null;
      onChange();
    },
    cancel(): void {
      open = null;
      onChange();
    },
    async confirm(): Promise<void> {
      const settling = open;
      if (!settling || settling.sending) return;
      const { techId } = settling.tech;
      settling.sending = true;
      waiting.set(techId, settling);
      onChange();
      try {
        answered(settling, await settling.flow.confirm());
      } finally {
        // A throw (e.g. in the reload) must not leave Confirm stuck on sending.
        settling.sending = false;
        waiting.delete(techId);
        onChange();
      }
    },
  };
}
