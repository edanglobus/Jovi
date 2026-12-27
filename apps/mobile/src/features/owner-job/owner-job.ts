// Owner job (B187, design S.4 owner-job-given-back-default): one open job as the owner sees it,
// with its Status, Price and Tech share rows. The API decides the job and its percents; this
// only words them. Spec: agent-os/specs/2026-12-19-0335-job-percent-screens
// B198: the given-back banner. Spec: agent-os/specs/2026-12-19-0410-give-back-reason
// B311: the Edit job button. Spec: agent-os/specs/2026-12-21-0104-phone-owner-job-edit-button
import {
  addedByTech,
  type BusinessActions,
  businessClock,
  type Cents,
  closeShown,
  dateTimeFormat,
  formatMoney,
  formatTime,
  type JobDetail,
  type JobStatus,
  jobCopyText,
  statusWord,
  taxPercentText,
  typedPhone,
  waitsForTech,
} from "@jovi/shared";
import type { IconName } from "@jovi/ui";
import { t } from "../../i18n";
import { ownerJobCloseRoute, ownerJobEditRoute } from "./routes";

const LOCALE = "en-US";

export interface OwnerJobContext {
  /** IANA zone of the business; the job's time reads in it. */
  timeZone: string;
  now: Date;
}

/** The Tech share row: the job's own percent, else what the close follows without one. */
export const techShareLine = (jobPercent: number | null, followPercent: number): string =>
  jobPercent === null
    ? t("ownerJob.shareDefault", { percent: followPercent })
    : t("ownerJob.shareJobOnly", { percent: jobPercent });

/** Who has the job: a tech, or no one yet; an owner, who has no split (B710); not known yet. */
export type JobHolder = "tech" | "owner" | "asking";

export interface OwnerJobRow {
  key: "status" | "tech" | "price" | "tax" | "techShare";
  label: string;
  value: string;
  hint?: string;
  /** The Tech share row, when there is a share to change. */
  opens?: boolean;
}

export interface OwnerJobKnow {
  key: string;
  icon: IconName;
  label: string;
  value: string;
}

/** The person to go to and to call (B788); null without `customer.view`. */
export interface OwnerJobContact {
  /** Their name, else the phone number. */
  title: string;
  phone: string | null;
  address: string | null;
  /** The job as text to paste in a chat. */
  all: string;
}

export interface OwnerJobView {
  header: string;
  jobType: string;
  contact: OwnerJobContact | null;
  /** "Added by Dani Reyes · Today 2:10 PM" on a job a tech added (B438); else null. */
  addedLine: string | null;
  rows: OwnerJobRow[];
  /** The note and the answers of What to ask, as the tech has them on his page; [] when none. */
  know: OwnerJobKnow[];
  /** The latest hand-back's words while the job waits for a tech again; else null. */
  givenBack: { title: string; line: string } | null;
}

/** The day of a time in the zone, as YYYY-MM-DD, to tell the business's today. */
const dayOf = (at: string | Date, timeZone: string): string =>
  businessClock(new Date(at), timeZone).day;

/** today: how a time on the business's today reads; any other day reads `Mon D time`. */
function whenOf(
  at: string,
  ctx: OwnerJobContext,
  today: (time: string) => string = (time) => t("ownerJob.today", { time }),
): string {
  const zone = { locale: LOCALE, timeZone: ctx.timeZone };
  const time = formatTime(at, zone);
  if (dayOf(at, ctx.timeZone) === dayOf(ctx.now, ctx.timeZone)) {
    return today(time);
  }
  const day = dateTimeFormat(LOCALE, {
    month: "short",
    day: "numeric",
    timeZone: ctx.timeZone,
  }).format(new Date(at));
  return t("ownerJob.onDay", { day, time });
}

function addedLine({ timeline }: JobDetail, ctx: OwnerJobContext): string | null {
  const added = addedByTech(timeline);
  if (!added) return null;
  const by = added.name
    ? t("pastJob.timeline.addedBy", { name: added.name })
    : t("pastJob.timeline.addedByTech");
  return `${by} · ${whenOf(added.at, ctx)}`;
}

/** "8.25%, added on top of the price", or "No tax" when someone said so. */
const rateLine = (rate: number) =>
  rate === 0 ? t("priced.noTax") : t("ownerJob.taxOnTop", { rate: taxPercentText(rate) });

// No contact without customer.view: nothing shows rather than a guess.
function contactOf(job: JobDetail, { timeZone }: OwnerJobContext): OwnerJobContact | null {
  if (!job.customer) return null;
  const { name, phone, address } = job.customer;
  const { number, scheduledAt } = job;
  return {
    title: name ?? (phone ? typedPhone(phone) : t("ownerJob.customer")),
    phone,
    address,
    all: jobCopyText({
      jobType: job.jobType.name,
      number,
      scheduledAt,
      timeZone,
      name,
      phone,
      address,
    }),
  };
}

/** Plain digits for a number: a car year is 2008, never 2,008. */
const answerText = (value: JobDetail["customFieldList"][number]["value"]): string =>
  typeof value === "boolean" ? t(value ? "newJob.yes" : "newJob.no") : String(value);

function knowOf({ customer, customFieldList }: JobDetail): OwnerJobKnow[] {
  const answers = customFieldList.map(({ key, label, value }) => ({
    key: `field.${key}`,
    icon: "briefcase" as const,
    label,
    value: answerText(value),
  }));
  const note = customer?.notes;
  if (!note) return answers;
  return [{ key: "note", icon: "message", label: t("newJob.note"), value: note }, ...answers];
}

/** Who has the job (B786). A tech who was removed has no name any more. */
const techLine = ({ status, techName }: JobDetail): string =>
  techName ?? t(waitsForTech(status) ? "ownerJob.noTech" : "person.removed");

export function ownerJobView(
  job: JobDetail,
  followPercent: number,
  ctx: OwnerJobContext,
  holder: JobHolder = "tech",
): OwnerJobView {
  const given = job.givenBack;
  const word = t(`status.${statusWord(job.status)}`);
  const status = job.urgent ? `${word}, ${t("board.urgent")}` : word;
  const rows: OwnerJobRow[] = [
    { key: "status", label: t("ownerJob.status"), value: status },
    { key: "tech", label: t("ownerJob.tech"), value: techLine(job) },
  ];
  if (job.quotedPriceCents !== null) {
    rows.push({
      key: "price",
      label: t("ownerJob.price"),
      value: formatMoney(job.quotedPriceCents as Cents, LOCALE),
      hint: t("ownerJob.priceHint"),
    });
  }
  if (job.taxBasisPoints != null) {
    rows.push({ key: "tax", label: t("priced.tax"), value: rateLine(job.taxBasisPoints) });
  }
  const shares: Record<JobHolder, string> = {
    tech: techShareLine(job.jobPercent, followPercent),
    owner: t("ownerJob.noSplit"),
    asking: "",
  };
  rows.push({
    key: "techShare",
    label: t("ownerJob.techShare"),
    value: shares[holder],
    opens: holder === "tech",
  });
  return {
    header:
      job.scheduledAt === null
        ? t("ownerJob.headerNoTime", { number: job.number })
        : t("ownerJob.header", { number: job.number, when: whenOf(job.scheduledAt, ctx) }),
    jobType: job.jobType.name,
    contact: contactOf(job, ctx),
    addedLine: addedLine(job, ctx),
    rows,
    know: knowOf(job),
    givenBack: given && {
      title:
        given.techName === null
          ? t("ownerJob.givenBackNoName")
          : t("ownerJob.givenBack", { name: given.techName }),
      line: t("ownerJob.givenBackLine", {
        when: whenOf(given.at, ctx, (time) => time),
        reason: given.reason,
      }),
    },
  };
}

export type OwnerJobState = "loading" | "failed" | "offline" | "ready";

export function ownerJobState(read: {
  isPending: boolean;
  data: JobDetail | undefined;
  offline: boolean;
}): OwnerJobState {
  if (read.data) return "ready";
  if (read.isPending) return "loading";
  return read.offline ? "offline" : "failed";
}

export interface OwnerJobStateCard {
  title: string;
  body: string | null;
  tone: "neutral" | "danger" | "warning";
  action: { kind: "retry"; label: string } | null;
}

/** The card of a state, or of a canceled job (B584): its words and its one button. "ready" shows no card. */
export function ownerJobStateCard(
  state: Exclude<OwnerJobState, "ready"> | "canceled",
): OwnerJobStateCard {
  switch (state) {
    case "canceled":
      return { title: t("ownerJob.canceled"), body: null, tone: "neutral", action: null };
    case "loading":
      return { title: t("ownerJob.loading"), body: null, tone: "neutral", action: null };
    case "failed":
      return {
        title: t("ownerJob.failed"),
        body: t("ownerJob.failedBody"),
        tone: "danger",
        action: { kind: "retry", label: t("ownerJob.retry") },
      };
    case "offline":
      return {
        title: t("ownerJob.offline"),
        body: t("ownerJob.offlineBody"),
        tone: "warning",
        action: { kind: "retry", label: t("ownerJob.checkConnection") },
      };
  }
}

/** Statuses a job can still be edited in (the API refuses the rest). */
const OPEN: readonly JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

/**
 * Edit job (design 252:8929): an open job and `job.create` in the job's own business, from the
 * session's token. Display only; the API checks every call. Else null.
 */
export function editJobButton(
  job: Pick<JobDetail, "id" | "businessId" | "status">,
  businesses: BusinessActions,
): { label: string; route: ReturnType<typeof ownerJobEditRoute> } | null {
  const canCreate = businesses[job.businessId]?.includes("job.create") ?? false;
  if (!OPEN.includes(job.status) || !canCreate) return null;
  return { label: t("ownerJob.editJob"), route: ownerJobEditRoute(job.id, job.businessId) };
}

/** Cancel job, last on the page: an open job, for who may. Display only; the API checks. */
export const canCancelJob = (
  job: Pick<JobDetail, "businessId" | "status">,
  businesses: BusinessActions,
): boolean =>
  OPEN.includes(job.status) && (businesses[job.businessId]?.includes("job.cancel") ?? false);

/**
 * Close job (B522): a job a tech holds, by the web's rule (`closeShown`). The main button once the tech
 * arrived; before that the next step is usually the tech's. Display only; the API checks. Else null.
 */
export function closeJobButton(
  job: Pick<JobDetail, "id" | "businessId" | "status" | "techId">,
  businesses: BusinessActions,
): { label: string; isMain: boolean; route: ReturnType<typeof ownerJobCloseRoute> } | null {
  const actions = businesses[job.businessId] ?? [];
  const rights = {
    canClose: actions.includes("job.close"),
    canSeeAll: actions.includes("job.view_all"),
  };
  if (job.techId === null || !closeShown(job.status, rights)) return null;
  return {
    label: t("ownerJob.closeJob"),
    isMain: job.status === "arrived",
    route: ownerJobCloseRoute(job.id, job.businessId),
  };
}
