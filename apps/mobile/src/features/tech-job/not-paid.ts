// The words of a job closed as not paid (B933): what the customer still owes, and when the split comes.
// Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import { type Cents, formatMoney, type JobClose } from "@jovi/shared";
import { t } from "../../i18n";
import { type CloseForm, priceMissing } from "./close-form";

/** Whose job it is: the person's with a part of the price, a tech's an owner closes, or an owner's own. */
export type WhoseJob = { kind: "mine" | "own" } | { kind: "tech"; name: string };

export const whoseJob = (techName: string | null, hasShare: boolean): WhoseJob => {
  if (techName !== null) return { kind: "tech", name: techName };
  return { kind: hasShare ? "mine" : "own" };
};

/** When the split comes: nothing is counted before the customer paid. */
export const splitLater = (whose: WhoseJob): string =>
  whose.kind === "tech"
    ? t("close.notPaid.later.tech", { name: whose.name })
    : t(`close.notPaid.later.${whose.kind}`);

/** Under Not paid yet on the form. With a fee or a part's price the price can't come later (B1008). */
export const notPaidHint = (form: CloseForm, whose: WhoseJob): string =>
  form.amountText !== "" || priceMissing(form) ? splitLater(whose) : t("close.notPaid.noPrice");

const owedLine = (owedCents: number | null): string =>
  owedCents === null
    ? t("close.notPaid.noPrice")
    : t("close.notPaid.owes", { amount: formatMoney(owedCents as Cents) });

/** After the close, or while it waits on the phone. */
export const notPaidLines = (owedCents: number | null, whose: WhoseJob): string[] => [
  owedLine(owedCents),
  splitLater(whose),
];

/** The blue page: what is owed, big. */
export function notPaidWords(
  owedCents: number | null,
  whose: WhoseJob,
  say = { title: t("close.end.title"), toGet: t("close.notPaid.toGet") },
) {
  return owedCents === null
    ? { title: say.title, line: t("close.notPaid.yet"), notes: notPaidLines(null, whose) }
    : {
        title: formatMoney(owedCents as Cents),
        line: say.toGet,
        notes: [splitLater(whose)],
      };
}

/** What the API says is owed: undefined when the job is not closed as not paid. */
export const owedOf = ({ notPaid }: JobClose): number | null | undefined =>
  notPaid ? notPaid.totalCents : undefined;
