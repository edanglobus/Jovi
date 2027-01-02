// What an offer says side by side in the new look (B900, design/v4/servlex-look/5-offers.webp). Only what a
// tech may know before yes: never the street, the notes or the customer (F2).
import {
  businessClock,
  DEFAULT_LOCALE,
  formatDay,
  inLine,
  jobWhen,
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

/** On until the job is over, or the offer's own hour. */
const clashOf = (from: number, busy: readonly BusyTime[] | null) =>
  busy?.find((job) => from < job.to && from + OFFER_MINUTES * MINUTE_MS > job.from);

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
    /** Null: their day is not read, so nobody can say if it fits. */
    busy: readonly BusyTime[] | null;
  },
) {
  const { scheduledAt, jobType, urgent, area } = offer;
  const { now, timeZone, busy } = view;
  const dayOf = (at: Date) => businessClock(at, timeZone).day;
  const day = scheduledAt && dayOf(new Date(scheduledAt));
  const from = scheduledAt ? Date.parse(scheduledAt) : now.getTime();
  const clash = clashOf(from, busy);
  const usual = usualText(offer);
  return {
    title: commas([
      day && day !== dayOf(now) ? formatDay(day, DEFAULT_LOCALE) : null,
      scheduledAt ? timeText(scheduledAt, timeZone) : t("techJob.now"),
      inLine(jobType.name),
    ]),
    line: commas([urgent ? t("techJob.urgent") : null, area]),
    good: busy && !clash ? t("offers.fits") : null,
    amount: amountOf(offer),
    note: clash
      ? { text: t("offers.clash", { time: clash.start }), isWarning: true }
      : usual
        ? { text: usual, isWarning: false }
        : null,
    takesBoth: clash !== undefined,
  };
}

/** The offer's own page (B1014, design/v4/servlex-look/round-10 62): one fact a row, then if it fits their day. */
export function offerFacts(offer: OfferView, view: Parameters<typeof offerLook>[1]) {
  const { scheduledAt, jobType, urgent, area, priceCents, keepCents, keepPercent } = offer;
  const { now, timeZone, busy } = view;
  const clash = clashOf(scheduledAt ? Date.parse(scheduledAt) : now.getTime(), busy);
  const time = scheduledAt
    ? jobWhen(scheduledAt, {
        now,
        timeZone,
        locale: DEFAULT_LOCALE,
        words: { today: t("offers.today"), tomorrow: t("offers.tomorrow") },
      })
    : t("techJob.now");
  const percent = keepPercent === null ? null : t("offers.percent", { percent: keepPercent });
  const facts = [
    { key: "job", value: jobType.name },
    { key: "time", value: commas([time, urgent ? t("techJob.urgent") : null]) },
    { key: "area", value: area },
    { key: "price", value: priceCents === null ? null : moneyText(priceCents) },
    { key: "keep", value: keepCents === null ? percent : moneyText(keepCents), isMine: true },
  ] as const;
  const fits = clash ? t("offers.clashLine", { time: clash.start }) : t("offers.fitsLine");
  return {
    rows: facts.flatMap(({ key, value, ...look }) =>
      value ? [{ key, label: t(`offers.fact.${key}`), value, ...look }] : [],
    ),
    line: [busy && fits, t("offers.after")].filter(Boolean).join(" "),
  };
}

export type OfferLook = ReturnType<typeof offerLook>;
