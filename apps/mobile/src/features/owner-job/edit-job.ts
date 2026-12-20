// Edit job (B273, design E.1 owner-job-edit-job-default): the owner changes a job's time and
// length. Sends only what differs from the saved job; the API decides (editJob, B85, B204).
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
import {
  type ApiResult,
  businessClock,
  type Calendar,
  type CallInput,
  DEFAULT_LOCALE,
  editJob,
  formatTime,
  type JobDetail,
  jobLengthMinutesSchema,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  type LengthChip,
  lengthChipsFor,
  lengthChipText,
  overlapDialog,
  scheduledAtFromPick,
} from "../job-time";

type EditBody = CallInput<typeof editJob>["body"];
/** `api.call` from features/auth; tests pass a fake. */
export type EditCallApi = (
  route: typeof editJob,
  input: CallInput<typeof editJob>,
) => Promise<ApiResult<unknown>>;

export type EditOutcome =
  | { kind: "unchanged" | "edited" | "closed" }
  | { kind: "tech_busy"; busyJobIds: string[] }
  /** A field's problem, by the body path it belongs to (scheduledAt, durationMinutes). */
  | { kind: "invalid"; fieldErrors: Record<string, string> }
  | { kind: "gone" | "failed"; message: string };

export interface EditJobView {
  header: string;
  title: string;
  /** The shown time (UTC): the picked one, else the saved one, else the created time. */
  at: string;
  jobType: { name: string; line: string };
  date: string;
  startTime: string;
  startTimeProblem: string | null;
  length: { minutes: number; chips: LengthChip[]; helper: string; problem: string | null };
}

const dayOf = (at: Date, timeZone: string) => businessClock(at, timeZone).day;

/** "Today, Dec 20" on the business's today; else "Mon, Dec 21". */
function dateText(at: string, now: Date, timeZone: string): string {
  const when = new Date(at);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, ...options }).format(when);
  if (dayOf(when, timeZone) === dayOf(now, timeZone)) {
    return t("ownerJob.edit.today", { day: format({ month: "short", day: "numeric" }) });
  }
  return format({ weekday: "short", month: "short", day: "numeric" });
}

function outcomeOf(result: ApiResult<unknown>): EditOutcome {
  if (result.ok) return { kind: "edited" };
  const { code, details } = result.error;
  if (code === "tech_busy") {
    const busyJobIds = (details ?? []).filter((d) => d.path === "busyJobIds").map((d) => d.message);
    return { kind: "tech_busy", busyJobIds };
  }
  if (code === "validation_failed" && details?.length) {
    return {
      kind: "invalid",
      fieldErrors: Object.fromEntries(details.map((d) => [d.path, d.message])),
    };
  }
  if (result.status === 404 || code === "not_found" || code === "illegal_status_change") {
    return { kind: "gone", message: t("ownerJob.edit.gone") };
  }
  return { kind: "failed", message: t("ownerJob.edit.failed") };
}

/** One job's edit: the owner's picks, kept until saved or closed. */
export function createEditJobFlow(options: {
  call: EditCallApi;
  job: JobDetail;
  timeZone: string;
}) {
  const { call, job, timeZone } = options;
  let scheduledAt = job.scheduledAt;
  let durationMinutes = job.durationMinutes;
  let otherOpen = false;
  let fieldErrors: Record<string, string> = {};
  let sent: EditBody | null = null;

  async function send(body: EditBody): Promise<EditOutcome> {
    sent = body;
    const outcome = outcomeOf(await call(editJob, { params: { jobId: job.id }, body }));
    fieldErrors = outcome.kind === "invalid" ? outcome.fieldErrors : {};
    return outcome;
  }

  return {
    view(now: Date): EditJobView {
      // A Now job shows its created time; untouched, no scheduledAt is sent.
      const shown = scheduledAt ?? job.createdAt;
      const chips = lengthChipsFor(durationMinutes).map((chip) =>
        otherOpen ? { ...chip, selected: chip.minutes === null } : chip,
      );
      return {
        header: job.techName
          ? t("ownerJob.edit.headerTech", { number: job.number, name: job.techName })
          : t("ownerJob.headerNoTime", { number: job.number }),
        title: t("ownerJob.edit.title"),
        at: shown,
        jobType: {
          name: job.jobType.name,
          line: t("ownerJob.edit.jobTypeLine", {
            length: lengthChipText(job.jobType.durationMinutes),
          }),
        },
        date: dateText(shown, now, timeZone),
        startTime: formatTime(shown, { locale: DEFAULT_LOCALE, timeZone }),
        startTimeProblem: fieldErrors.scheduledAt ?? null,
        length: {
          minutes: durationMinutes,
          chips,
          helper: t("newJob.length.helper"),
          problem: fieldErrors.durationMinutes ?? null,
        },
      };
    },
    /** The picker's Date: its local fields are the business's wall time. */
    pickTime(picked: Date) {
      scheduledAt = scheduledAtFromPick(picked, timeZone);
      delete fieldErrors.scheduledAt;
    },
    /** A chip; null is Other, which keeps the length until minutes are typed. */
    pickLength(minutes: number | null) {
      otherOpen = minutes === null;
      if (minutes !== null) durationMinutes = minutes;
      delete fieldErrors.durationMinutes;
    },
    /** Other's minutes; anything but whole minutes is 0, so Save shows the problem. */
    typeOtherLength(text: string) {
      otherOpen = true;
      durationMinutes = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
      delete fieldErrors.durationMinutes;
    },
    async save(): Promise<EditOutcome> {
      if (!jobLengthMinutesSchema.safeParse(durationMinutes).success) {
        fieldErrors = { durationMinutes: t("newJob.problem.lengthInvalid") };
        return { kind: "invalid", fieldErrors };
      }
      const timeChanged = scheduledAt !== null && scheduledAt !== job.scheduledAt;
      const lengthChanged = durationMinutes !== job.durationMinutes;
      if (!timeChanged && !lengthChanged) return { kind: "unchanged" };
      return send({
        businessId: job.businessId,
        ...(timeChanged ? { scheduledAt } : {}),
        ...(lengthChanged ? { durationMinutes } : {}),
      });
    },
    /** After the overlap dialog: the same fields again, with allowOverlap. */
    saveAnyway(): Promise<EditOutcome> {
      return send({ ...(sent ?? { businessId: job.businessId }), allowOverlap: true });
    },
    /** The overlap dialog's Change time: nothing is sent, the picks stay. */
    changeTime(): EditOutcome {
      return { kind: "closed" };
    },
    cancel(): EditOutcome {
      return { kind: "closed" };
    },
  };
}

export type EditJobFlow = ReturnType<typeof createEditJobFlow>;

/** New job's overlap words, with Edit job's buttons ("Change time", "Save anyway"). */
export function editOverlapDialog(input: {
  techName: string;
  busyJobIds: readonly string[];
  calendar: Calendar | undefined;
  scheduledAt: string;
  durationMinutes: number;
}): { title: string; body: string; changeTime: string; anyway: string } {
  const { title, body } = overlapDialog(input);
  return {
    title,
    body,
    changeTime: t("ownerJob.edit.changeTime"),
    anyway: t("ownerJob.edit.saveAnyway"),
  };
}
