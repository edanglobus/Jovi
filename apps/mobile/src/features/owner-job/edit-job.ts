// Edit job (B273, design E.1 owner-job-edit-job-default): the owner changes a job's time and
// length. Sends only what differs from the saved job; the API decides (editJob, B85, B204).
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
// B311 (design 252:9008): the job type sheet. A new type sends jobTypeId with customFields {};
// its length follows the type unless Length is picked after it.
// Spec: agent-os/specs/2026-12-21-0104-phone-owner-job-edit-button
import {
  type ApiResult,
  businessClock,
  type Calendar,
  type CallInput,
  DEFAULT_LOCALE,
  editJob,
  formatTime,
  type JobDetail,
  type JobType,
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
  /** `at`: the sent start (UTC), whose day's calendar names the busy jobs. */
  | { kind: "tech_busy"; busyJobIds: string[]; at: string }
  /** A field's problem, by its body path (scheduledAt, durationMinutes, jobTypeId, customFields.<key>). */
  | { kind: "invalid"; fieldErrors: Record<string, string> }
  | { kind: "gone" | "failed"; message: string };

/** What a job type pick needs: a live type, or the job's own. */
export type PickedType = Pick<JobType, "id" | "name" | "durationMinutes">;

export interface EditJobView {
  header: string;
  title: string;
  /** The shown time (UTC): the picked one, else the saved one, else the created time. */
  at: string;
  /** The picked job type's id (the job's own until another is picked). */
  jobTypeId: string;
  jobType: { name: string; line: string };
  jobTypeSheetOpen: boolean;
  /** A 400 on jobTypeId or customFields.<key>, shown under the job type card. */
  jobTypeProblem: string | null;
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

function outcomeOf(result: ApiResult<unknown>, at: string): EditOutcome {
  if (result.ok) return { kind: "edited" };
  const { code, details } = result.error;
  if (code === "tech_busy") {
    const busyJobIds = (details ?? []).filter((d) => d.path === "busyJobIds").map((d) => d.message);
    return { kind: "tech_busy", busyJobIds, at };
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
  /** Another type than the job's own; null keeps the job's. */
  let pickedType: PickedType | null = null;
  /** Length picked after a type change: sent; else the API gives the new type's length. */
  let lengthPicked = false;
  let sheetOpen = false;
  let fieldErrors: Record<string, string> = {};
  let sent: EditBody | null = null;

  async function send(body: EditBody): Promise<EditOutcome> {
    sent = body;
    const at = body.scheduledAt ?? job.scheduledAt ?? job.createdAt;
    const outcome = outcomeOf(await call(editJob, { params: { jobId: job.id }, body }), at);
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
          : t("ownerJob.edit.header", { number: job.number }),
        title: t("ownerJob.edit.title"),
        at: shown,
        jobTypeId: pickedType?.id ?? job.jobTypeId,
        jobType: {
          name: pickedType?.name ?? job.jobType.name,
          line: t("ownerJob.edit.jobTypeLine", {
            length: lengthChipText(pickedType?.durationMinutes ?? job.jobType.durationMinutes),
          }),
        },
        jobTypeSheetOpen: sheetOpen,
        jobTypeProblem: jobTypeProblem(fieldErrors),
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
      if (minutes !== null) {
        durationMinutes = minutes;
        lengthPicked = true;
      }
      delete fieldErrors.durationMinutes;
    },
    openJobTypes() {
      sheetOpen = true;
    },
    /** Cancel or a tap outside: nothing changes. */
    closeJobTypes() {
      sheetOpen = false;
    },
    /**
     * A row of the sheet: closes it; another type fills Length with its usual length. The job's
     * own type again gives back the job's saved length, so nothing changed is sent.
     */
    pickJobType(type: PickedType) {
      sheetOpen = false;
      if (type.id === (pickedType?.id ?? job.jobTypeId)) return;
      const own = type.id === job.jobTypeId;
      pickedType = own ? null : type;
      durationMinutes = own ? job.durationMinutes : type.durationMinutes;
      lengthPicked = false;
      otherOpen = false;
      fieldErrors = Object.fromEntries(
        Object.entries(fieldErrors).filter(([path]) => !isJobTypePath(path)),
      );
    },
    async save(): Promise<EditOutcome> {
      if (!jobLengthMinutesSchema.safeParse(durationMinutes).success) {
        fieldErrors = { durationMinutes: t("newJob.problem.lengthInvalid") };
        return { kind: "invalid", fieldErrors };
      }
      const timeChanged = scheduledAt !== null && scheduledAt !== job.scheduledAt;
      const lengthChanged = pickedType ? lengthPicked : durationMinutes !== job.durationMinutes;
      if (!pickedType && !timeChanged && !lengthChanged) return { kind: "unchanged" };
      return send({
        businessId: job.businessId,
        ...(pickedType ? { jobTypeId: pickedType.id, customFields: {} } : {}),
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

const isJobTypePath = (path: string) => path === "jobTypeId" || path.startsWith("customFields.");

/** The job type card's problem: the job type's, else the first custom field's. */
function jobTypeProblem(fieldErrors: Record<string, string>): string | null {
  const path = Object.keys(fieldErrors).find(isJobTypePath);
  return path === undefined ? null : (fieldErrors[path] ?? null);
}

/** The Job type sheet's words. */
export const jobTypeSheetWords = () => ({
  title: t("ownerJob.edit.jobTypeTitle"),
  helper: t("ownerJob.edit.jobTypeHelper"),
  cancel: t("ownerJob.edit.cancel"),
});

export interface JobTypeRow {
  id: string;
  name: string;
  line: string;
  picked: boolean;
  /** What a tap on the row picks. */
  type: PickedType;
}

/**
 * The sheet's rows: the business's live types in pack order. The job's own type, when no longer
 * live (an edited type is a new row, B112), comes first so the picked mark is never lost.
 */
export function jobTypeRows(
  job: JobDetail,
  jobTypes: readonly PickedType[],
  pickedId: string,
): JobTypeRow[] {
  const { name, durationMinutes } = job.jobType;
  const own: PickedType = { id: job.jobTypeId, name, durationMinutes };
  const types = jobTypes.some((type) => type.id === job.jobTypeId) ? jobTypes : [own, ...jobTypes];
  return types.map((type) => ({
    id: type.id,
    name: type.name,
    line: t("ownerJob.edit.jobTypeUsually", { length: lengthChipText(type.durationMinutes) }),
    picked: type.id === pickedId,
    type,
  }));
}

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
