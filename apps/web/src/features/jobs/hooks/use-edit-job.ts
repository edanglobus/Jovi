// Edit job in the job drawer (B273): the draft, one editJob call at a time, Tech busy, then every
// ["jobs"] query reads again. What is sent and shown comes from ../edit.ts.
// A save refused after its form went is said on the job, or on the page (`late`, B550).
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
import {
  businessClock,
  type JobDetail,
  type JobEditExtras,
  jobEditExtraProblems,
  typedFieldProblems,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { problemText } from "../../new-job";
import { editTheJob, jobTypesQuery, readCalendarDay } from "../api";
import {
  canEditJob,
  type EditBody,
  type EditDraft,
  type EditPlace,
  editAnswer,
  editBody,
  editBusyText,
  editFields,
  lateEditReason,
  shownLength,
  shownTime,
  startEdit,
  withExtras,
  withField,
  withJobType,
  withLength,
  withStart,
} from "../edit";
import { jobTitle } from "../jobs";
import type { JobDetailView } from "./use-job-detail";
import { type LateSend, useLateSaves } from "./use-late-saves";

type EditResult = Awaited<ReturnType<typeof editTheJob>>;
type Problems = Partial<Record<EditPlace, string>>;

export function useEditJob(
  businessId: string | null,
  jobId: string | null,
  detail: JobDetailView,
  actions: readonly string[],
) {
  const client = useQueryClient();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [problems, setProblems] = useState<Problems>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ body: EditBody; title: string; words: string } | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // An answer can come after the form closed, or opened again: it acts only on its own visit.
  const visit = useRef(0);
  const older = useLateSaves<LateSend & { reason: string }>(businessId, jobId, (send) => ({
    title: t("jobs.edit.lateFailed", { job: send.jobTitle }),
    reason: send.reason,
  }));
  const job = detail.state === "ready" ? detail.job : null;
  const open = openFor !== null && openFor === jobId && job !== null && draft !== null;
  const types = useQuery({
    ...jobTypesQuery(businessId as string),
    enabled: open && businessId !== null,
  });
  const jobTypes = types.data ?? [];

  const startClean = () => {
    visit.current += 1;
    setProblems({});
    setBanner(null);
    setBusy(null);
  };
  const close = () => {
    startClean();
    setOpenFor(null);
    setDraft(null);
  };

  const change = (next: EditDraft, place: EditPlace | null) => {
    setDraft(next);
    if (place) setProblems(({ [place]: _, ...rest }) => rest);
  };

  /** Tech busy's words: the busy jobs found in the day's calendar, else the short form. */
  async function busyWords(job: JobDetail, body: EditBody, busyJobIds: string[], timeZone: string) {
    const start = body.scheduledAt ?? job.scheduledAt ?? job.createdAt;
    const day = businessClock(new Date(start), timeZone).day;
    const calendar = await readCalendarDay(job.businessId, day).catch(() => undefined);
    return editBusyText({
      job,
      busyJobIds,
      start,
      minutes: body.durationMinutes ?? shownLength(draft ?? startEdit(job), job, jobTypes),
      timeZone,
      calendarJobs: calendar?.jobs ?? [],
    });
  }

  /** Its form went: the jobs read again, a newer form stays as it is. */
  function landLate(job: JobDetail, result: EditResult) {
    void client.invalidateQueries({ queryKey: ["jobs"] });
    if (result.ok) return;
    const send = { businessId: job.businessId, jobId: job.id, jobTitle: jobTitle(job) };
    older.fail({ ...send, reason: lateEditReason(result) }, result.error.code);
  }

  /** What the answer does to its own form. */
  async function land(job: JobDetail, body: EditBody, result: EditResult, timeZone: string) {
    const answer = editAnswer(result);
    switch (answer.kind) {
      case "edited":
        close();
        await client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      case "tech_busy": {
        const askedIn = visit.current;
        const words = await busyWords(job, body, answer.busyJobIds, timeZone);
        if (visit.current === askedIn) setBusy({ body, title: words.title, words: words.body });
        else landLate(job, result);
        return;
      }
      case "invalid":
        setProblems(answer.problems);
        setBanner(answer.general);
        return;
      case "gone":
        setBanner(answer.message);
        void client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      case "failed":
        setBanner(answer.message);
        return;
    }
  }

  async function send(body: EditBody, timeZone: string) {
    if (!job || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    older.forget();
    const sentIn = visit.current;
    try {
      const result = await editTheJob(job.id, body);
      if (visit.current !== sentIn) {
        landLate(job, result);
        return;
      }
      setBusy(null);
      await land(job, body, result, timeZone);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return {
    open,
    job: open ? job : null,
    draft: open ? draft : null,
    jobTypes,
    /** The picked job type's own fields. */
    fields: draft ? editFields(draft, jobTypes) : [],
    problems,
    banner,
    busy,
    sending,
    /** The open job's older save, refused after its form went. */
    notice: older.notice,
    /** The same for other jobs: for the page's banners. */
    late: older.late,
    /** Edit job shows in the footer (display only; the API checks every call). */
    shown: (status: JobDetail["status"]) => job !== null && canEditJob(status, actions),
    onOpen: () => {
      if (!job || !jobId) return;
      startClean();
      setOpenFor(jobId);
      setDraft(startEdit(job));
    },
    onCancel: close,
    onJobType: (jobTypeId: string) => draft && change(withJobType(draft, jobTypeId), "jobType"),
    onField: (key: string, value: string | boolean) =>
      draft && change(withField(draft, key, value), `customFields.${key}`),
    onLength: (minutes: number) => draft && change(withLength(draft, minutes), "length"),
    onStart: (scheduledAt: string) => draft && change(withStart(draft, scheduledAt), "startTime"),
    onExtras: (extras: Partial<JobEditExtras>, place: EditPlace | null = null) =>
      draft && change(withExtras(draft, extras), place),
    shownTime: () => (job && draft ? shownTime(draft, job) : null),
    onSave: (timeZone: string) => {
      if (!job || !draft) return;
      const fields = editFields(draft, jobTypes);
      const body = editBody(draft, fields);
      // Untouched fields are not sent, so an older job may lack one its type asks for now.
      const missing = Object.entries({
        ...(body?.customFields && typedFieldProblems(draft.customFields, fields)),
        ...jobEditExtraProblems(draft.extras),
      });
      if (missing.length > 0) {
        setProblems(Object.fromEntries(missing.map(([path, one]) => [path, problemText(one)])));
        return;
      }
      if (body === null) close();
      else void send(body, timeZone);
    },
    onChangeTime: () => setBusy(null),
    onSaveAnyway: (timeZone: string) => {
      if (busy) void send({ ...busy.body, allowOverlap: true }, timeZone);
    },
  };
}

export type EditJobView = ReturnType<typeof useEditJob>;
