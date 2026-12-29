// Settling with a tech (F5, B89): the Confirm settlement dialog's words, what Confirm does, and the
// desk that holds the open dialog (B381; one for all screens: settle-desks.ts). One Idempotency-Key per dialog, so Try again never
// makes two settlements.
// Spec: agent-os/specs/2026-12-15-0630-owner-balances, 2026-12-23-1433-phone-money-v4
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

export type SettleDialog = {
  title: string;
  body: string;
  confirm: string;
  /** `confirm` without the amount, for a sheet whose title has it: "Dani paid me". */
  shortConfirm: string;
  /** The tech's first name, for the lines behind the amount. */
  first: string;
  cancel: string;
  /** Once it is settled: "You and Dani are square". */
  square: string;
  /** The title in two parts, for the sheet: who gives whom, and the amount. */
  lead: string;
  amount: string;
  /** In full, as two techs may share a first name. */
  name: string;
};

/** "Dani", or the whole "Removed person". */
export const firstOf = (techName: string | null) => firstNameOf(techName) || personName(techName);

/** Below 0 the tech owes and the owner receives; above 0 the business pays the tech. */
export function settleDialog(tech: {
  techName: string | null;
  balanceCents: number;
  /** "Mike R.", where two techs share a first name. */
  shortName?: string | undefined;
}): SettleDialog {
  const amount = formatMoney(Math.abs(tech.balanceCents) as Cents);
  const name = personName(tech.techName);
  // The dialog only opens for a balance not 0 (canCloseWeek); 0 reads as "paid".
  const side = settleSide(tech.balanceCents) ?? "paid";
  const first = tech.shortName ?? firstOf(tech.techName);
  return {
    title: t(`money.settle.${side}.title`, { first, amount }),
    body: t(`money.settle.${side}.body`, { name }),
    confirm: t(`money.settle.${side}.confirm`, { first, amount }),
    shortConfirm: t(`money.settle.${side}.short`, { first }),
    first,
    cancel: t("money.settle.cancel"),
    square: t("money.settle.square", { first }),
    lead: t(`money.settle.${side}Lead`, { first }),
    amount,
    name,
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

/** One dialog's Close week. `call` is `api.call`, `reload` reads balances and lines again. */
export function settleFlow(options: {
  businessId: string;
  techId: string;
  techName: string | null;
  shortName?: string | undefined;
  /** What the person sees now. Fixed here, so the words, the body and the key always match. */
  balanceCents: number;
  call: (
    route: typeof closeSettlement,
    input: SettleInput,
  ) => Promise<ApiResult<{ settlement: Settlement }>>;
  newKey: () => string;
  reload: () => Promise<void>;
}) {
  const { businessId, techId, techName, shortName, balanceCents, call, newKey, reload } = options;
  const body = { businessId, techId, seenBalanceCents: balanceCents };
  let key: string | null = null;
  /** The server may have settled although we saw a failure: read again, but let no one wait for it. */
  const failed = (code: string | null): SettleOutcome => {
    void reload().catch(() => undefined);
    return code === null || code === "service_unavailable"
      ? { kind: "unsure", text: t("common.noAnswer") }
      : { kind: "failed", text: t("money.settle.failed") };
  };
  return {
    words: settleDialog({ techName, balanceCents, shortName }),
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
      // Nothing was sent, so nothing to undo: the next dialog gets a new flow and key.
    },
  };
}

type Tech = {
  techId: string;
  techName: string | null;
  balanceCents: number;
  shortName?: string | undefined;
  /** How many are behind the balance, where that is known. */
  jobs?: number;
};

/** One dialog, from Settle up to its answer. It lives on after Cancel while its call is out. */
type Settling = {
  tech: Tech;
  flow: ReturnType<typeof settleFlow>;
  sending: boolean;
  failed: string | null;
  /** The balances were refused since: its late answer writes no note, as that names the tech. */
  isDropped?: boolean;
};

export type SettleDeskState = {
  dialog: {
    techId: string;
    balanceCents: number;
    jobs: number | undefined;
    words: SettleDialog;
    sending: boolean;
    failed: string | null;
  } | null;
  /** Just settled: the check turns into "You and Dani are square" until it is closed. */
  square: SettleDialog | null;
  /** The line over the rows: why the last Settle up didn't go through. */
  note: string | null;
};

/** The line for an answer that came after its dialog was closed. */
const LATE_NOTE = {
  settled: null,
  already_settled: null,
  balance_changed: "money.settle.failedWith",
  failed: "money.settle.failedWith",
  unsure: "money.settle.unsureWith",
} as const satisfies Record<SettleOutcome["kind"], string | null>;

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
  let square: SettleDialog | null = null;
  let note: { techId: string; text: string } | null = null;
  let closed = false;
  /** Dialogs waiting for an answer, by tech. */
  const waiting = new Map<string, Settling>();

  const readAgain = async (techId: string) => {
    if (!closed) await reload(techId);
  };

  const start = (tech: Tech): Settling => ({
    tech,
    flow: settleFlow({ businessId, ...tech, call, newKey, reload: () => readAgain(tech.techId) }),
    sending: false,
    failed: null,
  });

  function answered(settling: Settling, outcome: SettleOutcome) {
    if (closed) return;
    const { techId, techName } = settling.tech;
    if (open !== settling) {
      // They left thinking it was settled, so a refusal is told like a failure (as on the web).
      const key = LATE_NOTE[outcome.kind];
      if (key && !settling.isDropped)
        note = { techId, text: t(key, { name: personName(techName) }) };
      return;
    }
    if (outcome.kind === "failed" || outcome.kind === "unsure") {
      // The dialog stays, with its key, for Try again.
      settling.failed = outcome.text;
      return;
    }
    open = null;
    if (outcome.kind === "settled") {
      square = settling.flow.words;
      haptic("success");
    } else note = { techId, text: outcome.text };
  }

  return {
    state: (): SettleDeskState => ({
      dialog: open && {
        techId: open.tech.techId,
        balanceCents: open.tech.balanceCents,
        jobs: open.tech.jobs,
        words: open.flow.words,
        sending: open.sending,
        failed: open.failed,
      },
      square,
      note: note?.text ?? null,
    }),
    /** The same line, only when it is about this tech. */
    noteFor: (techId: string): string | null => (note?.techId === techId ? note.text : null),
    open(tech: Tech): void {
      // Still sending for this tech: show that dialog again, so one settle-up is never sent twice.
      open = waiting.get(tech.techId) ?? start(tech);
      open.isDropped = false;
      square = null;
      note = null;
      onChange();
    },
    cancel(): void {
      open = null;
      square = null;
      onChange();
    },
    /** The balances were refused: nothing that names a tech stays, or comes back with them. */
    drop(): void {
      for (const settling of waiting.values()) settling.isDropped = true;
      open = null;
      square = null;
      note = null;
      onChange();
    },
    /** The person left: no dialog, and an answer still on its way does nothing here. */
    close(): void {
      closed = true;
      open = null;
      square = null;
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

export type Desk = ReturnType<typeof settleDesk>;
