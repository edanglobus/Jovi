// The delete screen of the phone in words (B324), from the shared steps and the work not sent yet.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import {
  type AccountDeletion,
  type Cents,
  type DeleteAccountMessage,
  type DeleteAccountState,
  formatMoney,
  isDeleteWord,
  resendText,
  SMS_CODE_LENGTH,
} from "@jovi/shared";
import { personName, type TextKey, t } from "../../i18n";
import { unsentWords } from "../../i18n/unsent-words";
import type { AllUnsent } from "../shell";

export interface DeleteAccountView {
  title: string;
  /** Under the title: what goes, or what to do first. */
  body: string | null;
  lines: string[];
  /** The lines name what must be settled first: there is no way on. */
  blocked: boolean;
  /** Work that is only on this phone; the person keeps the account or drops it. */
  unsent: { lines: string[]; keep: string; drop: string } | null;
  field: { label: string; value: string } | null;
  /** Under the field. */
  hint: string | null;
  code: { digits: string; sentTo: string; resend: { label: string; wait: string | null } } | null;
  /** False while a new code would replace the one Try again sends. */
  canResend: boolean;
  button: { label: string; busy: boolean; disabled: boolean } | null;
  message: string | null;
  tryAgain: string | null;
  logOut: string | null;
  isLoading: boolean;
  canClose: boolean;
}

const messages: Record<DeleteAccountMessage, TextKey> = {
  send_limited: "me.delete.sendLimited",
  send_failed: "me.delete.sendFailed",
  no_login_email: "me.delete.noLoginEmail",
  check_failed: "me.delete.checkFailed",
  changed: "me.delete.changed",
  code_wrong: "me.login.emailCode.wrong",
  delete_limited: "me.login.edit.limited",
  delete_failed: "me.delete.failed",
  log_out_failed: "me.delete.logOutFailed",
};

const count = ({ moves, closes, photos }: AllUnsent["waiting"]) => moves + closes + photos;
/** Nothing of the person is only on this phone. */
export const isNothingUnsent = (unsent: AllUnsent) =>
  !unsent.broken && count(unsent.waiting) + count(unsent.refused) === 0;

function unsentLines({ waiting, refused, broken }: AllUnsent): string[] {
  return [
    ...(count(waiting) > 0
      ? [t("me.delete.unsent.waiting", { things: unsentWords(waiting) })]
      : []),
    ...(count(refused) > 0
      ? [t("me.delete.unsent.refused", { things: unsentWords(refused) })]
      : []),
    ...(broken ? [t("me.delete.unsent.broken")] : []),
    t("me.delete.unsent.lost"),
  ];
}

/** The open balances first, then the started jobs, each with its business: never added up. */
function blockLines({ businesses }: AccountDeletion): string[] {
  const balances = businesses.flatMap(({ name: business, balances: open }) =>
    open.map(({ techName, balanceCents }) =>
      t(balanceCents < 0 ? "me.delete.owes" : "me.delete.isOwed", {
        name: personName(techName || null),
        amount: formatMoney(Math.abs(balanceCents) as Cents),
        business,
      }),
    ),
  );
  const jobs = businesses
    .filter(({ startedJobs }) => startedJobs > 0)
    .map(({ name: business, startedJobs }) =>
      t("me.delete.startedJobs", { count: startedJobs, business }),
    );
  return [...balances, ...jobs];
}

const closesLines = ({ businesses }: AccountDeletion) =>
  businesses
    .filter(({ closes }) => closes)
    .map(({ name: business }) => t("me.delete.closes", { business }));

const clearLines = (deletion: AccountDeletion) => [
  ...closesLines(deletion),
  t("me.delete.moneyLines"),
  ...deletion.businesses.map(({ name: business }) =>
    t("me.delete.nothingOpen", { amount: formatMoney(0 as Cents), business }),
  ),
  t("me.delete.download"),
];

const empty: DeleteAccountView = {
  title: "",
  body: null,
  lines: [],
  blocked: false,
  unsent: null,
  field: null,
  hint: null,
  code: null,
  canResend: false,
  button: null,
  message: null,
  tryAgain: null,
  logOut: null,
  isLoading: false,
  canClose: true,
};

const buttonOf = ({ busy, unknown, message }: DeleteAccountState, disabled: boolean) => ({
  // Try again is the same press: the same code goes out.
  label: t(unknown || message === "check_failed" ? "me.login.tryAgain" : "me.data.delete"),
  busy: busy === "delete" || busy === "send",
  disabled,
});

/** Step 1: what is erased or what blocks, then the DELETE field. */
function checkView(state: DeleteAccountState): Partial<DeleteAccountView> {
  const { deletion, word } = state;
  if (!deletion) return {};
  if (!deletion.canDelete) {
    return {
      body: t("me.delete.settleFirst"),
      lines: [...blockLines(deletion), ...closesLines(deletion)],
      blocked: true,
    };
  }
  return {
    body: t("me.delete.erased"),
    lines: clearLines(deletion),
    field: { label: t("me.delete.typeWord"), value: word },
    hint: t("me.delete.codeHint"),
    button: buttonOf(state, !isDeleteWord(word)),
  };
}

function codeView(state: DeleteAccountState): Partial<DeleteAccountView> {
  const { digits, email, resendIn, unknown } = state;
  return {
    title: t("me.login.emailCode.title"),
    body: unknown ? t("me.delete.unknown") : t("me.delete.codeBody"),
    code: {
      digits,
      sentTo: t("me.login.emailCode.sentTo", { email }),
      resend: { label: t("me.login.emailCode.resend"), wait: resendText(resendIn).wait },
    },
    canResend: !unknown,
    button: buttonOf(state, digits.length < SMS_CODE_LENGTH),
  };
}

/** Work not sent yet comes before the DELETE field or the code: it is lost with the account. */
function withUnsent(
  shown: DeleteAccountView,
  step: DeleteAccountState["step"],
  { unsent, mustWarn }: { unsent: AllUnsent | "failed" | null; mustWarn: boolean },
): DeleteAccountView {
  const held = { ...shown, field: null, hint: null, code: null, button: null };
  if (mustWarn && unsent !== null && unsent !== "failed") {
    const [keep, drop] = [t("me.delete.unsent.keep"), t("me.delete.unsent.drop")];
    return { ...held, unsent: { lines: unsentLines(unsent), keep, drop } };
  }
  // At the code step the list was read before, and is read again by the press.
  if (step === "code") return shown;
  if (unsent === null) return { ...held, isLoading: true };
  if (unsent !== "failed") return shown;
  return { ...held, message: t("me.delete.unsent.failed"), tryAgain: t("me.login.tryAgain") };
}

/** The account is gone: only a log out that failed leaves something to press. */
function deletedView(base: DeleteAccountView, { message }: DeleteAccountState): DeleteAccountView {
  const isStuck = message === "log_out_failed";
  return {
    ...base,
    title: t("me.delete.done"),
    isLoading: !isStuck,
    logOut: isStuck ? t("me.delete.logOut") : null,
  };
}

/** The steps with nothing to type. */
function plainView(base: DeleteAccountView, state: DeleteAccountState): DeleteAccountView | null {
  switch (state.step) {
    case "stopped":
      return { ...base, message: t("me.delete.stopped") };
    case "deleted":
      return deletedView(base, state);
    case "failed":
      return { ...base, message: t("me.delete.loadFailed"), tryAgain: t("me.login.tryAgain") };
    case "closed":
    case "loading":
      return { ...base, isLoading: true };
    default:
      return null;
  }
}

export function deleteAccountView(
  state: DeleteAccountState,
  phone: { unsent: AllUnsent | "failed" | null; mustWarn: boolean },
): DeleteAccountView {
  const { step, busy, message } = state;
  const base: DeleteAccountView = {
    ...empty,
    title: t("me.delete.title"),
    canClose: busy !== "delete" && busy !== "log_out" && step !== "deleted",
    message: message ? t(messages[message]) : null,
  };
  const plain = plainView(base, state);
  if (plain) return plain;
  // The only way on is log out, also after a log out that failed.
  if (message === "no_login_email" || message === "log_out_failed") {
    return { ...base, logOut: t("me.delete.logOut") };
  }
  const shown = { ...base, ...(step === "check" ? checkView(state) : codeView(state)) };
  return shown.blocked ? shown : withUnsent(shown, step, phone);
}
