// Past job (B314, design 73:4165): a done job, read only, with its close photo (268:9504, 268:9584,
// 268:9666). The API decides the job and signs the link; this only words them.
// Spec: agent-os/specs/2026-12-21-0631-close-photo-view
import {
  type ApiClient,
  type ClosePhoto,
  closedJobLine,
  closedJobZone,
  dateTimeFormat,
  type FixRequest,
  formatTime,
  getJobClosePhoto,
  type JobDetail,
  shownStart,
  typedPhone,
  valueOrThrow,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { MoneyCard } from "./past-job-money";

// B316: the Money and Timeline cards live in their own file to keep this one short.
export * from "./past-job-money";

const LOCALE = "en-US";

const dayOf = (at: string, timeZone: string) =>
  dateTimeFormat(LOCALE, { month: "short", day: "numeric", timeZone }).format(new Date(at));

const dayTimeOf = (at: string, timeZone: string) =>
  `${dayOf(at, timeZone)}, ${formatTime(at, { locale: LOCALE, timeZone })}`;

const titleOf = (job: Pick<JobDetail, "jobType" | "number">) =>
  t("pastJob.title", { jobType: job.jobType.name, number: job.number });

/** Which job, for a page that changes it: one customer can have two jobs. */
export function pastJobName(job: JobDetail, timeZone: string): string {
  const { title } = pastJobHeader(job, timeZone);
  return title === titleOf(job) ? title : `${title}, ${titleOf(job)}`;
}

export interface PastJobHeader {
  closedLine: string;
  title: string;
  note: string;
}

/** Adds "Originally scheduled for Dec 27" when it was done on another day (B627). */
function withPlan(line: string, job: JobDetail, closedAt: string | null, timeZone: string): string {
  if (job.scheduledAt === null) return line;
  const { plannedStart } = shownStart(
    { status: job.status, plannedStart: job.scheduledAt, closedAt },
    timeZone,
  );
  return plannedStart
    ? t("pastJob.originally", { line, date: dayOf(plannedStart, timeZone) })
    : line;
}

const lineOf = (job: JobDetail, timeZone: string): string => {
  const canceled = job.status === "canceled" && closedJobLine(job, closedJobZone(job, timeZone), t);
  return canceled || closeLine(job, timeZone);
};

/** The close is the timeline entry that moved the job to done (the newest one). */
function closeLine(job: JobDetail, timeZone: string): string {
  const close = job.timeline.findLast((entry) => entry.toStatus === "done");
  const day = close ? dayTimeOf(close.at, timeZone) : "";
  const line = close?.byName
    ? t("pastJob.closedBy", { day, name: close.byName })
    : t("pastJob.closed", { day });
  return withPlan(line, job, close?.at ?? null, timeZone);
}

export function pastJobHeader(job: JobDetail, timeZone: string): PastJobHeader {
  const closed = lineOf(job, timeZone);
  // Without customer.view, or once they are erased, the job names itself.
  const { name, phone } = job.customer ?? {};
  const who = name || (phone ? typedPhone(phone) : null);
  return {
    closedLine: who ? t("pastJob.jobAndLine", { job: titleOf(job), line: closed }) : closed,
    title: who ?? titleOf(job),
    note: t("pastJob.readOnly"),
  };
}

/** Display only: the API checks each correction. */
export const canFixAmount = (actions: readonly string[] | undefined): boolean =>
  actions?.includes("job.change_amount_after_close") ?? false;

export type PastJobState = "loading" | "failed" | "offline" | "ready";

export function pastJobState(read: {
  isPending: boolean;
  data: JobDetail | undefined;
  offline: boolean;
}): PastJobState {
  if (read.data) return "ready";
  if (read.isPending) return "loading";
  return read.offline ? "offline" : "failed";
}

export interface PastJobStateCard {
  title: string;
  body: string | null;
  tone: "neutral" | "danger" | "warning";
  action: { kind: "retry"; label: string } | null;
}

/** The card of a state, as Owner job shows it. "ready" shows no card. */
export function pastJobStateCard(state: Exclude<PastJobState, "ready">): PastJobStateCard {
  switch (state) {
    case "loading":
      return { title: t("pastJob.loading"), body: null, tone: "neutral", action: null };
    case "failed":
      return {
        title: t("pastJob.failed"),
        body: t("pastJob.failedBody"),
        tone: "danger",
        action: { kind: "retry", label: t("pastJob.retry") },
      };
    case "offline":
      return {
        title: t("pastJob.offline"),
        body: t("pastJob.offlineBody"),
        tone: "warning",
        action: { kind: "retry", label: t("pastJob.checkConnection") },
      };
  }
}

/** A new link each time the screen opens: nothing is kept (the link lives 5 minutes). */
export const closePhotoQuery = (
  api: Pick<ApiClient, "call">,
  ids: { jobId: string; businessId: string },
) => ({
  queryKey: ["closePhoto", ids.businessId, ids.jobId],
  queryFn: async (): Promise<ClosePhoto | null> =>
    valueOrThrow(
      await api.call(getJobClosePhoto, {
        params: { jobId: ids.jobId },
        query: { businessId: ids.businessId },
      }),
    ).photo,
  staleTime: 0,
  gcTime: 0,
});

export type ClosePhotoCard =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "failed"; message: string; retry: string }
  | { kind: "photo"; title: string; takenLine: string; hint: string; url: string };

/** imageFailedFor: the url whose image failed to load; a new link clears it. */
export function closePhotoCard(
  read: {
    isPending: boolean;
    isError: boolean;
    data: ClosePhoto | null | undefined;
    imageFailedFor: string | null;
  },
  timeZone: string,
): ClosePhotoCard {
  const failed = { kind: "failed", message: t("pastJob.photo.failed"), retry: t("pastJob.retry") };
  if (read.isError) return failed as ClosePhotoCard;
  if (read.data === null) return { kind: "none" };
  if (read.isPending || read.data === undefined) return { kind: "loading" };
  const photo = read.data;
  if (read.imageFailedFor === photo.url) return failed as ClosePhotoCard;
  const time = formatTime(photo.takenAt, { locale: LOCALE, timeZone });
  return {
    kind: "photo",
    title: t("pastJob.photo.title"),
    takenLine: photo.takenBy
      ? t("pastJob.photo.takenBy", { name: photo.takenBy, time })
      : t("pastJob.photo.taken", { time }),
    hint: t("pastJob.photo.hint"),
    url: photo.url,
  };
}

export interface FullSizeView {
  close: string;
  title: string;
  caption: string;
  /** The same in the new look, as a sentence. */
  taken: string;
  hint: string;
  url: string;
}

export function fullSizeView(job: JobDetail, photo: ClosePhoto, timeZone: string): FullSizeView {
  const when = `${dayOf(photo.takenAt, timeZone)}, ${formatTime(photo.takenAt, { locale: LOCALE, timeZone })}`;
  return {
    close: t("pastJob.full.close"),
    title: titleOf(job),
    caption: photo.takenBy
      ? t("pastJob.full.caption", { name: photo.takenBy, when })
      : t("pastJob.full.captionNoName", { when }),
    taken: photo.takenBy
      ? t("pastJob.full.taken", { name: photo.takenBy, when })
      : t("pastJob.full.takenNoName", { when }),
    hint: t("pastJob.full.hint"),
    url: photo.url,
  };
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

export const clampZoom = (scale: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));

export interface PhotoViewer {
  open: boolean;
  zoom: number;
}

export type PhotoViewerAction =
  | { type: "open" }
  | { type: "close" }
  | { type: "pinch"; scale: number };

/** The full size modal: opens at 1x, pinch stays between 1x and 4x, close resets. */
export function photoViewer(state: PhotoViewer, action: PhotoViewerAction): PhotoViewer {
  switch (action.type) {
    case "open":
      return { open: true, zoom: MIN_ZOOM };
    case "close":
      return { open: false, zoom: MIN_ZOOM };
    case "pinch":
      return { ...state, zoom: clampZoom(action.scale) };
  }
}

export type PastJobCardName = "header" | "note" | "closePhoto" | "money" | "timeline";

/** The cards Past job shows, in order (B316). A failed money read hides nothing else. */
export function pastJobCards(cards: {
  closePhoto: ClosePhotoCard;
  money: MoneyCard;
}): PastJobCardName[] {
  return [
    "header",
    "note",
    ...(cards.closePhoto.kind === "none" ? [] : (["closePhoto"] as const)),
    "money",
    "timeline",
  ];
}

/** What the tech asked about this job ("Question a line"), or null. */
export function openQuestionOf(
  asks: readonly Pick<FixRequest, "jobId" | "techName" | "reason" | "note">[] | undefined,
  jobId: string,
): { title: string; text: string } | null {
  const ask = asks?.find((one) => one.jobId === jobId);
  if (!ask) return null;
  const reason = t(`money.question.reason.${ask.reason}`);
  return {
    title: t("board.question", { name: personName(ask.techName) }),
    text: ask.note ? t("pastJob.question", { reason, note: ask.note }) : reason,
  };
}
