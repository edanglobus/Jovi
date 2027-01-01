// A tech's Today in words (B352, design/v4/ux-review/phone-tech-today.png): the offers, the next job,
// the rest of today and coming up. The API picks the jobs; this picks the next one and says it, in the
// time zone of each job's business.
// Specs: agent-os/specs/2026-12-24-0040-phone-today-v4, 2026-12-26-1930-today-shows-waiting-jobs
import {
  type BusinessActions,
  businessClock,
  callUrl,
  DEFAULT_LOCALE,
  formatDay,
  type JobWork,
  type MySchedule,
  type OfferView,
  type ScheduleJob,
  statusWord,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import { nowJob } from "../do-now";
import { seesAll } from "../job-routes";
import { commas, dayAhead, spanText, spanWords, timeText } from "../job-words";
import type { ScheduleState } from "../my-schedule";
import { type MoveOrSave, pendingMove, type SavedAction, waitingFor } from "./close-outbox";
import { type MeasureMiles, offerMiles } from "./offer";
import { jobRoute, offerRoute } from "./routes";
import type { PhoneLocation } from "./status-point";
import { jobButtons, mayClose, type NextStep } from "./work";

const MINUTE_MS = 60_000;

const dayAt = (at: string | Date, timeZone: string) => businessClock(new Date(at), timeZone).day;

// Offers

/** Only what an offer may show before Accept: never an address, phone, customer or price (F2). */
export function offerCards(
  offers: readonly OfferView[],
  view: {
    now: Date;
    /** The phone's own, as on the offer page. */
    timeZone: string;
    /** By job id; none or null: not measured. */
    miles: ReadonlyMap<string, number | null>;
  },
) {
  const { now, timeZone } = view;
  const whenOf = (at: string | null) => {
    if (at === null) return t("techJob.now");
    const day = dayAt(at, timeZone);
    const isToday = day === dayAt(now, timeZone);
    return commas([isToday ? null : formatDay(day, DEFAULT_LOCALE), timeText(at, timeZone)]);
  };
  return offers.map(({ jobId, businessId, jobType, urgent, scheduledAt, area, sentAt }) => {
    const miles = view.miles.get(jobId) ?? null;
    return {
      jobId,
      title: jobType.name,
      line: commas([
        urgent ? t("techJob.urgent") : null,
        whenOf(scheduledAt),
        area,
        miles === null ? null : t("techToday.miles", { miles }),
      ]),
      sent: t("techToday.sent", { time: spanText(sentAt, now) }),
      href: offerRoute(businessId, jobId),
    };
  });
}

export const offersProblem = (errorCode: string | null) =>
  errorCode === null
    ? null
    : {
        text: t(
          errorCode === "service_unavailable" ? "techJob.offersOffline" : "techJob.offersFailed",
        ),
        action: t("techJob.retry"),
      };

/** One reading per offer while Today is open: the API allows 10 an hour, so no refresh reads it again. */
export const offerMilesOptions = (
  phone: PhoneLocation,
  measureOf: (offer: OfferView) => MeasureMiles,
  offer: OfferView,
) =>
  queryOptions({
    queryKey: ["todayOfferMiles", offer.businessId, offer.jobId],
    queryFn: () => offerMiles(phone, measureOf(offer)),
    // Unlike Infinity, an invalidate of every query skips it too.
    staleTime: "static",
    gcTime: 0,
    retry: false,
  });

// Next job and later today

export interface DayInput {
  /** When the schedule was read. */
  now: Date;
  schedule: MySchedule;
  /** Still open from before today; undefined while not read. */
  earlier: readonly ScheduleJob[] | undefined;
  /** What waits on the phone to be sent. */
  saved: readonly SavedAction[];
  /** What getJobWork answered; null: not theirs any more. */
  works: ReadonlyMap<string, JobWork | null>;
  businesses: BusinessActions;
}

/** A job with its business's zone, how far its day is, and its saved status. */
export interface DayJob extends ScheduleJob {
  timeZone: string;
  today: string;
}

/** From `now`, not the answer's own today: a saved schedule can be from yesterday. */
export function dayJobs({ now, schedule, earlier, saved }: Omit<DayInput, "works" | "businesses">) {
  const zones = new Map(schedule.businesses.map(({ id, timeZone }) => [id, timeZone]));
  return [...(earlier ?? []), ...schedule.jobs]
    .filter((job) => waitingFor(saved, job.id) === undefined)
    .map((job): DayJob => {
      const timeZone = zones.get(job.businessId) ?? "UTC";
      const status = pendingMove(saved, job.id)?.status ?? job.status;
      return { ...job, status, timeZone, today: dayAt(now, timeZone) };
    })
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

export const isMoving = ({ status }: ScheduleJob) => status !== "accepted";

/** The one they are on: the latest, as one from before can be forgotten. Else the first to come. */
const pickNext = (jobs: readonly DayJob[]): DayJob | undefined =>
  jobs.findLast(isMoving) ?? jobs.find((job) => job.day >= job.today);

/** The jobs whose names Today shows: today's, and the next one. */
export function jobsToRead(input: Omit<DayInput, "works" | "businesses">): ScheduleJob[] {
  const jobs = dayJobs(input);
  const next = pickNext(jobs);
  // A saved close is not one of the day's jobs, but Today still says whose it is.
  const closed = [...(input.earlier ?? []), ...input.schedule.jobs].filter(
    ({ id }) => waitingFor(input.saved, id) !== undefined,
  );
  return [...jobs.filter((job) => job.id === next?.id || job.day === job.today), ...closed];
}

function whenOf({ start, day, today }: DayJob, now: Date): string {
  if (day !== today) return dayAhead(day, today);
  const left = Date.parse(start) - now.getTime();
  return left <= 0
    ? t("techToday.dueNow")
    : t("techToday.in", { time: spanWords(Math.ceil(left / MINUTE_MS)) });
}

/** A job of a later day has no button: it can't be on the way yet. */
function stepOf(job: DayJob, businesses: BusinessActions) {
  if (!isMoving(job) && job.day !== job.today) return null;
  const { step } = jobButtons(job.status, mayClose(businesses, job.businessId));
  return step && { label: t(step.label), to: step.to };
}

/** The person's own job, so their id is not needed: nobody else has it. */
export const nowOf = (
  { businessId, id, status, start, timeZone }: DayJob,
  title: string,
  businesses: BusinessActions,
) =>
  nowJob(
    { businessId, id, status, start, title, techId: "me", techName: null },
    { userId: "me", actions: businesses[businessId] ?? [], timeZone },
  );

function nextCard(job: DayJob, { now, works, businesses }: DayInput) {
  const { id, businessId, address, jobType, start, status, timeZone } = job;
  const customer = works.get(id)?.customer;
  const name = customer?.name ?? null;
  return {
    jobId: id,
    businessId,
    address,
    label: isMoving(job) ? t(`status.${statusWord(status)}`) : t("techToday.nextJob"),
    when: isMoving(job) ? null : whenOf(job, now),
    title: name ?? jobType.name,
    line: commas([name ? jobType.name : null, timeText(start, timeZone), address]),
    step: stepOf(job, businesses),
    /** In place of the step while its day has not come. */
    now: job.day > job.today ? nowOf(job, name ?? jobType.name, businesses) : null,
    call: customer ? callUrl(customer.phone) : null,
    href: jobRoute(businessId, id),
  };
}

function laterRow(job: DayJob, { now, works, businesses }: DayInput) {
  const { id, businessId, address, jobType, start, timeZone } = job;
  const name = works.get(id)?.customer.name;
  const isLater = Date.parse(start) > now.getTime();
  return {
    id,
    title: commas([timeText(start, timeZone), name ?? jobType.name]),
    line: name ? jobType.name : address,
    now: isLater ? nowOf(job, name ?? jobType.name, businesses) : null,
    href: jobRoute(businessId, id),
  };
}

/** Its customer is not read before its day: the job type and address say enough here. */
function comingRow(job: DayJob, businesses: BusinessActions) {
  const { id, businessId, address, jobType, start, timeZone, day, today } = job;
  return {
    id,
    title: jobType.name,
    line: commas([dayAhead(day, today), timeText(start, timeZone), address]),
    now: nowOf(job, jobType.name, businesses),
    href: jobRoute(businessId, id),
  };
}

export function techToday(input: DayInput) {
  const { works, businesses } = input;
  const jobs = dayJobs(input).filter((job) => works.get(job.id) !== null);
  const next = pickNext(jobs);
  // A business with a board lists its jobs there already.
  const hasBoard = (job: DayJob) => seesAll(businesses[job.businessId] ?? []);
  const others = jobs.filter((job) => job !== next && !hasBoard(job));
  const later = others.filter((job) => job.day === job.today);
  return {
    next: next ? nextCard(next, input) : null,
    later: later.map((job) => laterRow(job, input)),
    comingUp: others.filter((job) => job.day > job.today).map((job) => comingRow(job, businesses)),
    empty: next ? null : t("techToday.empty"),
    /**
     * Nothing to do now or later today; a job of a later day may wait. One left open from before
     * today, at midnight too, is still to do; until those are read, nobody knows.
     */
    isQuiet:
      input.earlier !== undefined && !jobs.some((job) => isMoving(job) || job.day <= job.today),
  };
}

export type NextJob = NonNullable<ReturnType<typeof techToday>["next"]>;

/** Only On my way opens directions, once the move is taken or saved. */
export const opensDirections = (to: NextStep["to"], moved: MoveOrSave | null): boolean =>
  to === "on_the_way" && (moved?.kind === "moved" || moved?.kind === "saved");

/** In place of the next job, with nothing read; a saved schedule shows instead. */
export function scheduleProblem({ state, hasData }: { state: ScheduleState; hasData: boolean }) {
  if (hasData || state === "loading") return null;
  return state === "offline"
    ? { title: t("mySchedule.offline"), action: t("mySchedule.checkConnection") }
    : { title: t("techToday.failed"), action: t("mySchedule.retry") };
}
