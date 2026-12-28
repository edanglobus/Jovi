// What an offer says side by side in the new look (B900, design/v4/servlex-look/5-offers.webp). Only what a
// tech may know before yes: never the street, the notes or the customer (F2).
import {
  businessClock,
  DEFAULT_LOCALE,
  formatDay,
  type MySchedule,
  type OfferView,
} from "@jovi/shared";
import { t } from "../../i18n";
import { commas, moneyText, timeText } from "../job-words";
import { type SavedAction, waitingFor } from "./close-outbox";

const MINUTE_MS = 60_000;
/** An offer does not say how long the job takes, so an hour, as a job type starts with. */
const OFFER_MINUTES = 60;

/** When the tech has a job, in UTC milliseconds, with the words of its start. */
export interface BusyTime {
  from: number;
  to: number;
  start: string;
}

/** The jobs still on their schedule; one that is closed on the phone is done. */
export const busyTimes = (
  schedule: MySchedule | undefined,
  saved: readonly SavedAction[],
): BusyTime[] =>
  (schedule?.jobs ?? [])
    .filter((job) => waitingFor(saved, job.id) === undefined)
    .map(({ start, minutes, businessId }) => {
      const zone = schedule?.businesses.find(({ id }) => id === businessId)?.timeZone ?? "UTC";
      const from = Date.parse(start);
      return { from, to: from + minutes * MINUTE_MS, start: timeText(start, zone) };
    });

/** The offer says no zone. A business with no job of theirs yet is in none we know: then the phone's own. */
export const zoneIn =
  (schedule: MySchedule | undefined, phoneZone: string) =>
  ({ businessId }: Pick<OfferView, "businessId">): string =>
    schedule?.businesses.find(({ id }) => id === businessId)?.timeZone ?? phoneZone;

/** In the middle of a line: "lockout", but "AC repair". */
const inLine = (name: string) =>
  /^\p{Lu}(\P{Lu}|$)/u.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;

function amountOf({ priceCents, keepCents, keepPercent }: OfferView) {
  if (priceCents !== null && keepCents !== null) {
    return {
      value: moneyText(keepCents),
      under: t("offers.of", { amount: moneyText(priceCents) }),
    };
  }
  if (keepPercent === null) return null;
  return { value: t("offers.percent", { percent: keepPercent }), under: t("offers.noPrice") };
}

function usualText({ usualKeep }: OfferView): string | null {
  if (!usualKeep) return null;
  const [from, to] = [moneyText(usualKeep.fromCents), moneyText(usualKeep.toCents)];
  return from === to ? t("offers.usualSame", { from }) : t("offers.usual", { from, to });
}

export function offerLook(
  offer: OfferView,
  view: {
    now: Date;
    /** The business's. */
    timeZone: string;
    /** Null: not measured. */
    miles: number | null;
    busy: readonly BusyTime[];
  },
) {
  const { scheduledAt, jobType, urgent, area } = offer;
  const { now, timeZone, miles, busy } = view;
  const dayOf = (at: Date) => businessClock(at, timeZone).day;
  const day = scheduledAt && dayOf(new Date(scheduledAt));
  const from = scheduledAt ? Date.parse(scheduledAt) : now.getTime();
  const clash = busy.find((job) => from < job.to && from + OFFER_MINUTES * MINUTE_MS > job.from);
  const usual = usualText(offer);
  return {
    title: commas([
      day && day !== dayOf(now) ? formatDay(day, DEFAULT_LOCALE) : null,
      scheduledAt ? timeText(scheduledAt, timeZone) : t("techJob.now"),
      inLine(jobType.name),
    ]),
    line: commas([
      urgent ? t("techJob.urgent") : null,
      miles === null ? null : t("offers.miles", { count: miles }),
      area,
    ]),
    amount: amountOf(offer),
    note: clash
      ? { text: t("offers.clash", { time: clash.start }), isWarning: true }
      : usual
        ? { text: usual, isWarning: false }
        : null,
    takesBoth: clash !== undefined,
  };
}

export type OfferLook = ReturnType<typeof offerLook>;
