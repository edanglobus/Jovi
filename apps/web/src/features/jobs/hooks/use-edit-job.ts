// Edit job in the job drawer (B273): the draft, one editJob call at a time, Tech busy, then every
// ["jobs"] query reads again. What is sent and shown comes from ../edit.ts.
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
import { businessClock, type JobDetail } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { editTheJob, jobTypesQuery, readCalendarDay } from "../api";
import {
  canEditJob,
  type EditAnswer,
  type EditBody,
  type EditDraft,
  type EditPlace,
  editAnswer,
  editBody,
  editBusyText,
  shownLength,
  shownTime,
  startEdit,
  withJobType,
  withLength,
  withStart,
} from "../edit";
import type { JobDetailView } from "./use-job-detail";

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

  const change = (next: EditDraft, place: EditPlace) => {
    setDraft(next);
    setProblems(({ [place]: _, ...rest }) => rest);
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

  async function land(job: JobDetail, body: EditBody, answer: EditAnswer, timeZone: string) {
    switch (answer.kind) {
      case "edited":
        close();
        await client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      case "tech_busy": {
        const askedIn = visit.current;
        const words = await busyWords(job, body, answer.busyJobIds, timeZone);
        if (visit.current === askedIn) setBusy({ body, title: words.title, words: words.body });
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
    const sentIn = visit.current;
    try {
      const answer = editAnswer(await editTheJob(job.id, body));
      if (visit.current !== sentIn) {
        // Its form is gone: the jobs read again, a newer form stays as it is.
        void client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      }
      setBusy(null);
      await land(job, body, answer, timeZone);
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
    problems,
    banner,
    busy,
    sending,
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
    onLength: (minutes: number) => draft && change(withLength(draft, minutes), "length"),
    onStart: (scheduledAt: string) => draft && change(withStart(draft, scheduledAt), "startTime"),
    shownTime: () => (job && draft ? shownTime(draft, job) : null),
    onSave: (timeZone: string) => {
      const body = job && draft ? editBody(job, draft) : null;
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
