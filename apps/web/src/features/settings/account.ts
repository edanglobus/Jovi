// My account in words (B324): the login read, "Download my data" and the delete dialog. The steps
// are shared with the phone (@jovi/shared); here is what the web says at each.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import {
  type AccountDeletion,
  type Cents,
  type DeleteAccountMessage,
  type DeleteAccountState,
  formatMoney,
  getMyLogin,
  type MyDataState,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { personName, type TextKey, t } from "../../i18n";

export const readMyLogin = async () => valueOrThrow(await getApi().call(getMyLogin, {}));

/** "Bright Home, Fast Fix"; a name we could not read still counts. */
const namesText = (names: (string | null)[]) =>
  names.map((name) => name ?? t("settings.data.unnamed")).join(", ");

export function myDataLines({ step, leftOut, notQueued, hasQueued }: MyDataState): string[] {
  const wait = hasQueued ? [t("settings.data.queued")] : [];
  const missing =
    leftOut.length > 0 ? [t("settings.data.leftOut", { names: namesText(leftOut) })] : [];
  switch (step) {
    case "busy":
      return [t("settings.data.busy")];
    case "queued":
      return [t("settings.data.queued"), ...missing];
    case "queue_failed":
      return [t("settings.data.notQueued", { names: namesText(notQueued) }), ...wait, ...missing];
    case "too_big":
      return [t("settings.data.tooBig")];
    case "refused":
      return [t("settings.data.refused", { names: namesText(leftOut) })];
    case "failed":
      return [t("settings.data.failed"), ...wait];
    default:
      return [];
  }
}

/** The open balances first, then the started jobs, each with its business: never added up. */
export function blockLines({ businesses }: AccountDeletion): string[] {
  const balances = businesses.flatMap(({ name: business, balances: open }) =>
    open.map(({ techName, balanceCents }) =>
      t(balanceCents < 0 ? "settings.delete.owes" : "settings.delete.isOwed", {
        name: personName(techName),
        amount: formatMoney(Math.abs(balanceCents) as Cents),
        business,
      }),
    ),
  );
  const jobs = businesses
    .filter(({ startedJobs }) => startedJobs > 0)
    .map(({ name: business, startedJobs }) =>
      t("settings.delete.startedJobs", { count: startedJobs, business }),
    );
  return [...balances, ...jobs];
}

export const closesLines = ({ businesses }: AccountDeletion): string[] =>
  businesses
    .filter(({ closes }) => closes)
    .map(({ name: business }) => t("settings.delete.closes", { business }));

/** Nothing blocks: what closes, what stays, and $0.00 open in each business. */
export const clearLines = (deletion: AccountDeletion): string[] => [
  ...closesLines(deletion),
  t("settings.delete.moneyLines"),
  ...deletion.businesses.map(({ name: business }) =>
    t("settings.delete.nothingOpen", { amount: formatMoney(0 as Cents), business }),
  ),
  t("settings.delete.download"),
];

export const deleteMessages: Record<DeleteAccountMessage, TextKey> = {
  send_limited: "settings.delete.sendLimited",
  send_failed: "settings.delete.sendFailed",
  no_login_email: "settings.delete.noLoginEmail",
  check_failed: "settings.delete.checkFailed",
  changed: "settings.delete.changed",
  code_wrong: "settings.delete.codeWrong",
  delete_limited: "settings.delete.limited",
  delete_failed: "settings.delete.failed",
  log_out_failed: "settings.delete.logOutFailed",
};

/**
 * The browser's back must not take the dialog away: a delete is on its way, nobody knows if it
 * worked (Cancel lets go), or the account is gone and only the log out is left.
 */
export const mustStayOpen = ({ busy, step, unknown }: DeleteAccountState): boolean =>
  busy === "delete" || busy === "log_out" || step === "deleted" || unknown;
