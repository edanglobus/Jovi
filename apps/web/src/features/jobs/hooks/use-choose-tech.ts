// Who can take it in the job panel (B374, before: Choose a tech, B255): the free techs, asked when
// the job opens, and the assign call. A 409 tech_busy opens the Tech busy check; other failures show
// the Assign error banner and read the list again. Words come from assign.ts.
// An assign that fails once its job's panel is closed is kept in `late`, for the page (B443).
import { codeOf, type FreeTech, type FreeTechs, type JobListItem } from "@jovi/shared";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { assignTech, readFreeTechs } from "../api";
import { failureView, lateFailure } from "../assign";
import { jobTitle } from "../jobs";

/** The techs: loading, failed (with Try again), or the API's answer. */
export type TechList =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; free: FreeTechs };

export interface ChooseTechView {
  /** The panel has Who can take it. */
  shown: boolean;
  list: TechList;
  /** The Tech busy check is up for this tech. */
  busy: FreeTech | null;
  /** "Couldn't assign the job" banner; Try again only when no answer came. */
  failure: { reason: string; onRetry?: () => void } | null;
  sending: boolean;
  /** Assigns that failed after their panel closed: one per job, newest first. */
  late: { jobId: string; title: string; reason: string; onClose: () => void }[];
  onAssign: (techId: string) => void;
  onAssignAnyway: () => void;
  onPickAnother: () => void;
}

type Send = {
  businessId: string;
  jobId: string;
  /** Kept with the call: the job may leave the table before its answer. */
  jobTitle: string;
  techId: string;
  allowOverlap: boolean;
};

const ASSIGN_KEY = ["jobs", "assign"];

/** `job` is the one the panel is open on; `shown`: it waits for a tech and the person may assign. */
export function useChooseTech(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType"> | null,
  shown: boolean,
): ChooseTechView {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ code: string | null; send: Send } | null>(null);
  const [late, setLate] = useState<{ code: string | null; send: Send }[]>([]);
  const asks = shown && businessId !== null && jobId !== null;

  const free = useQuery({
    queryKey: ["jobs", "free-techs", businessId, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: asks,
    staleTime: 0,
    // Tech names leave memory with the panel.
    gcTime: 0,
  });

  const reset = () => {
    setBusyId(null);
    setFailure(null);
  };
  const dropLate = (id: string) => setLate((all) => all.filter(({ send }) => send.jobId !== id));

  // Another job in the panel, or none, starts clean, set during render so B never shows A's check.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    reset();
    if (jobId !== null) dropLate(jobId);
  }

  // A late failure belongs to its business: another one never shows it.
  if (late.some(({ send }) => send.businessId !== businessId)) {
    setLate(late.filter(({ send }) => send.businessId === businessId));
  }

  // An answer can come after the panel opened on another job: it acts only on its own job's.
  const openJob = useRef<string | null>(null);
  useEffect(() => {
    openJob.current = jobId;
  }, [jobId]);

  // The jobs with a call on its way. Set at once, before React shows the call as pending: two
  // quick presses send one call.
  const inFlight = useRef(new Set<string>());
  const assign = useMutation({
    mutationKey: ASSIGN_KEY,
    mutationFn: (send: Send) =>
      assignTech(send.businessId, send.jobId, send.techId, send.allowOverlap),
    onSettled: (_answer, _error, send) => {
      inFlight.current.delete(send.jobId);
    },
    onSuccess: (_answer, send) => {
      if (send.jobId === openJob.current) reset();
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error, send) => {
      const code = codeOf(error);
      if (send.jobId !== openJob.current) {
        dropLate(send.jobId);
        setLate((all) => [{ code, send }, ...all]);
        void client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      }
      if (code === "tech_busy" && !send.allowOverlap) {
        setBusyId(send.techId);
        return;
      }
      setBusyId(null);
      setFailure({ code, send });
      // Something changed: the list, the detail and the jobs read again.
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
  });

  // Every waiting call, not only the last one: two jobs can wait at once.
  const waiting = useMutationState({
    filters: { mutationKey: ASSIGN_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as Send).jobId,
  });

  const fire = (send: Send) => {
    if (inFlight.current.has(send.jobId)) return;
    inFlight.current.add(send.jobId);
    setFailure(null);
    assign.mutate(send);
  };
  const sendTo = (techId: string, allowOverlap: boolean) => {
    if (businessId === null || job === null) return;
    fire({ businessId, jobId: job.id, jobTitle: jobTitle(job), techId, allowOverlap });
  };

  const list: TechList = free.data
    ? { state: "ready", free: free.data }
    : free.isError
      ? { state: "error", onRetry: () => void free.refetch() }
      : { state: "loading" };

  return {
    shown: asks,
    list,
    busy: (asks && free.data?.techs.find((tech) => tech.id === busyId)) || null,
    failure: failureView(failure, fire),
    sending: jobId !== null && waiting.includes(jobId),
    late: late.map(({ code, send }) => ({
      jobId: send.jobId,
      ...lateFailure(send.jobTitle, code),
      onClose: () => dropLate(send.jobId),
    })),
    onAssign: (techId) => sendTo(techId, false),
    onAssignAnyway: () => {
      if (busyId !== null) sendTo(busyId, true);
    },
    onPickAnother: () => setBusyId(null),
  };
}
