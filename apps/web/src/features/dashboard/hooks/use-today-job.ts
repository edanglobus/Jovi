// The job open beside Today (B623): pressed on a row, or straight in Close job. A change made there
// reads Today again at once.
import type { Board, JobDetail } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCalendarJob } from "../../calendar";
import { closeShown } from "../../jobs";
import type { ScheduleView } from "../dashboard";
import { openableJobs } from "../today";

export type OpenTodayJob = (jobId: string, to?: "close") => void;

export function useTodayJob(
  businessId: string | null,
  board: Board | undefined,
  schedule: ScheduleView,
) {
  const client = useQueryClient();
  const calendar = schedule.show === "ready" ? schedule.calendar : null;
  const jobs = useMemo(() => board && openableJobs(board, calendar), [board, calendar]);
  const side = useCalendarJob(businessId, jobs, board === undefined);
  const openId = side.job?.id ?? null;
  const { detail, close, edit, resend, correction, openJob } = side.panel;
  const hasForm = close.open || edit.open || resend.open || (correction.shown && correction.open);

  // Close job needs the job and its row, so it opens once both are read.
  const [closing, setClosing] = useState<string | null>(null);
  const canStart = closing !== null && closing === openId && openJob?.id === openId;
  useEffect(() => {
    if (!canStart || detail.state === "loading") return;
    setClosing(null);
    if (detail.state === "ready" && closeShown(detail.job.status, close.rights)) close.onOpen();
  });

  const held = useRef<JobDetail | null>(null);
  const read = detail.state === "ready" ? detail.job : null;
  useEffect(() => {
    const before = held.current;
    held.current = read;
    // The first read of a job is no change; the same answer again keeps the same object.
    if (before === null || read === null || before.id !== read.id) return;
    void client.invalidateQueries({ queryKey: ["dashboard"] });
  }, [read, client]);

  const onOpenJob: OpenTodayJob = (jobId, to) => {
    const job = jobs?.jobs.find((one) => one.id === jobId);
    // What is being typed for this job stays: its row, still beside the panel, opens nothing over it.
    if (!job || (jobId === openId && hasForm)) return;
    setClosing(to === "close" ? jobId : null);
    side.onOpen(job);
  };
  /** A job of another day is not in today's read, so it has no panel here. */
  const hasPanel = (jobId: string) => jobs?.jobs.some((one) => one.id === jobId) ?? false;
  return { side, onOpenJob, hasPanel };
}
