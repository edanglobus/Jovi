// Choose a tech in the job drawer (B255): the tech list in place of the job, the picked tech,
// the free techs query and the assign call. A 409 tech_busy opens the Tech busy check; other
// failures show the Assign error banner and read the list again. Words come from assign.ts.
// An assign that fails once its job's list is closed is kept in `late`, for the page (B443).
import { codeOf, type FreeTech, type FreeTechs, type JobListItem } from "@jovi/shared";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { assignTech, readFreeTechs } from "../api";
import { failureView, lateFailure } from "../assign";
import { jobTitle } from "../jobs";

/** The tech list: loading, failed (with Try again), or the API's answer. */
export type TechList =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; free: FreeTechs };

export interface ChooseTechView {
  /** The drawer shows the tech list instead of the job. */
  open: boolean;
  list: TechList;
  picked: FreeTech | null;
  /** The Tech busy check is up for the picked tech. */
  busy: boolean;
  /** "Couldn't assign the job" banner; Try again only when no answer came. */
  failure: { reason: string; onRetry?: () => void } | null;
  sending: boolean;
  /** Assigns that failed after their list closed: one per job, newest first. */
  late: { jobId: string; title: string; reason: string; onClose: () => void }[];
  onOpen: () => void;
  /** Opens the list for a job the drawer is just opening on (Assign tech in its row, B345). */
  onOpenFor: (jobId: string) => void;
  onBack: () => void;
  onPick: (techId: string) => void;
  onAssign: (allowOverlap: boolean) => void;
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

/** `job` is the one the drawer is open on. */
export function useChooseTech(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType"> | null,
): ChooseTechView {
  const jobId = job?.id ?? null;
  const client = useQueryClient();
  // The job the list is open for.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ code: string | null; send: Send } | null>(null);
  const [late, setLate] = useState<{ code: string | null; send: Send }[]>([]);
  const open = openFor !== null && openFor === jobId && businessId !== null;

  const free = useQuery({
    queryKey: ["jobs", "free-techs", businessId, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: open,
    staleTime: 0,
    // Tech names leave memory once the list closes.
    gcTime: 0,
  });
  const techs = free.data?.techs ?? [];

  const reset = () => {
    setPickedId(null);
    setBusy(false);
    setFailure(null);
  };
  const back = () => {
    setOpenFor(null);
    reset();
  };

  // Another job in the drawer, or none, closes the list: a later click on the row shows the job.
  if (openFor !== null && openFor !== jobId) back();

  // A late failure belongs to its business: another one never shows it.
  if (late.some(({ send }) => send.businessId !== businessId)) {
    setLate(late.filter(({ send }) => send.businessId === businessId));
  }
  const dropLate = (id: string) => setLate((all) => all.filter(({ send }) => send.jobId !== id));

  // An answer can come after the list opened for another job: it acts only on its own job's list.
  const listJob = useRef<string | null>(null);
  useEffect(() => {
    listJob.current = open ? jobId : null;
  }, [open, jobId]);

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
      if (send.jobId === listJob.current) back();
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error, send) => {
      const code = codeOf(error);
      if (send.jobId !== listJob.current) {
        dropLate(send.jobId);
        setLate((all) => [{ code, send }, ...all]);
        void client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      }
      if (code === "tech_busy" && !send.allowOverlap) {
        // The check is about the tech that was sent, also when another one was picked since.
        setPickedId(send.techId);
        setBusy(true);
        return;
      }
      setPickedId(null);
      setBusy(false);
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
    assign.mutate(send);
  };

  const openList = (id: string) => {
    reset();
    dropLate(id);
    setOpenFor(id);
  };

  const list: TechList = free.data
    ? { state: "ready", free: free.data }
    : free.isError
      ? { state: "error", onRetry: () => void free.refetch() }
      : { state: "loading" };

  return {
    open,
    list,
    picked: techs.find((tech) => tech.id === pickedId) ?? null,
    busy: open && busy,
    failure: failureView(failure, (send) => {
      setFailure(null);
      fire(send);
    }),
    sending: jobId !== null && waiting.includes(jobId),
    late: late.map(({ code, send }) => ({
      jobId: send.jobId,
      ...lateFailure(send.jobTitle, code),
      onClose: () => dropLate(send.jobId),
    })),
    onOpen: () => {
      if (jobId !== null) openList(jobId);
    },
    onOpenFor: openList,
    onBack: back,
    onPick: (techId) => {
      setPickedId(techId);
      setBusy(false);
      setFailure(null);
    },
    onAssign: (allowOverlap) => {
      if (businessId === null || job === null || pickedId === null) return;
      fire({
        businessId,
        jobId: job.id,
        jobTitle: jobTitle(job),
        techId: pickedId,
        allowOverlap,
      });
    },
    onPickAnother: () => {
      setBusy(false);
      setPickedId(null);
    },
  };
}
