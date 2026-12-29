// The words of Settle-ups in the new look (B912, design/v4/servlex-look/31-finding-and-settling.webp): "Mike paid you",
// "Dec 13 to 19, 5 jobs". The lists, sums and months are those of settle-ups.ts; the two looks stand side by side until B920.
import {
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  type SettleUp,
  type SettleUpDetail,
  type SettleUpsPage,
  shortNames,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import {
  type SettleUpView,
  settleDirection,
  settleUpChips,
  settleUpGroups,
  settleUpJobRow,
  settleUpPeriod,
  techSettleDirection,
} from "./settle-ups";

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents, DEFAULT_LOCALE);

/** "Dec 13 to 19" of "Dec 13–19". */
const inWords = (period: string) => period.replace("–", " to ");

/** First names, "Mike R." when two share it. A deleted person has none here. */
const namesOf = (techs: SettleUpsPage["techs"]) =>
  shortNames(techs.map(({ techId, name }) => ({ id: techId, name: name ?? "" })));

export interface SettleUpLook {
  id: string;
  title: string;
  line: string;
  amount: string;
  /** Money that came to the owner, in green. */
  isGain: boolean;
}

/** Months as today; a row says who paid whom by first name, "Mike R." when two share it. */
export function settleUpMonths(
  items: SettleUp[],
  techs: SettleUpsPage["techs"],
  timeZone: string,
  now: Date,
): { key: string; title: string; rows: SettleUpLook[] }[] {
  const names = namesOf(techs);
  const byId = new Map(items.map((item) => [item.id, item]));
  return settleUpGroups(items, timeZone, now).map(({ key, month, rows }) => ({
    key,
    title: month,
    rows: rows.flatMap(({ id }) => {
      const item = byId.get(id);
      if (!item) return [];
      const name = names.get(item.techId) || personName(item.techName);
      const direction = settleDirection(item.amountCents, name);
      const period = inWords(settleUpPeriod(item.firstMoveAt, item.closedAt, timeZone, now));
      return {
        id,
        title: item.amountCents === 0 ? t("settleUps.look.even", { name }) : direction,
        line: `${period}, ${t("settleUps.jobs", { count: item.jobs })}`,
        amount: money(item.amountCents),
        isGain: item.amountCents < 0,
      };
    }),
  }));
}

const EVERYONE = "all";

/** "Everyone", then each tech by first name. */
export function settleUpPeople(techs: SettleUpsPage["techs"], selected: string | null) {
  const names = namesOf(techs);
  return settleUpChips(techs, selected).map(({ techId, label, selected: isPicked }) => ({
    id: techId ?? EVERYONE,
    label: techId === null ? t("settleUps.look.everyone") : names.get(techId) || label,
    on: isPicked,
  }));
}

/** One settle-up: who paid whom, over when and by whom it was closed, and what it adds up from. */
export function settleUpPage(detail: SettleUpDetail, now: Date, view: SettleUpView) {
  const { settleUp, timeZone, totals, closedByName, jobs } = detail;
  const { amountCents, firstMoveAt, closedAt, techId, techName } = settleUp;
  const period = inWords(settleUpPeriod(firstMoveAt, closedAt, timeZone, now));
  const name = namesOf([{ techId, name: techName }]).get(techId) || personName(techName);
  const isTech = view.side === "tech";
  const direction = isTech
    ? techSettleDirection(amountCents, view.businessName)
    : settleDirection(amountCents, name);
  const even = t(isTech ? "settleUps.look.evenAlone" : "settleUps.look.even", { name });
  const title = amountCents === 0 ? even : direction;
  const { techShareCents: share, partsPaidBackCents: parts, collectedCents } = totals;
  // The tech took in all of it: then the lines are a sum that ends in the amount.
  const addsUp = collectedCents - share - parts === -amountCents;
  const less = (cents: number) => `${addsUp && cents > 0 ? "−" : ""}${money(cents)}`;
  return {
    title,
    subtitle:
      settleUp.closedBy === null
        ? period
        : t("settleUps.look.closedBy", {
            period,
            name: closedByName?.split(" ")[0] || personName(closedByName),
          }),
    amount: money(amountCents),
    lines: [
      { key: "collected", label: t("settleUps.look.collected"), amount: money(collectedCents) },
      {
        key: "share",
        label: isTech ? t("mySettleUps.yourShare") : t("settleUps.techShare", { name }),
        amount: less(share),
      },
      {
        key: "parts",
        label: isTech ? t("settleUps.look.yourParts") : t("settleUps.look.parts", { name }),
        amount: parts === 0 ? t("settleUps.look.noParts") : less(parts),
      },
      { key: "paid", label: title, amount: money(amountCents) },
    ],
    jobsTotal: money(jobs.reduce((sum, job) => sum + (job.amountCents ?? 0), 0)),
  };
}

/** "Rekey" over "Fri, Dec 18, cash". */
export function settledJobLook(job: SettleUpDetail["jobs"][number], timeZone: string) {
  const { subtitle, amount } = settleUpJobRow(job, timeZone);
  return { title: `${job.jobType} #${job.number}`, line: subtitle.replace(" · ", ", "), amount };
}
