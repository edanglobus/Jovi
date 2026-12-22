// Choose a tech in the job drawer (B255): the tech list in place of the job, the picked tech,
// the free techs query and the assign call. A 409 tech_busy opens the Tech busy check; other
// failures show the Assign error banner and read the list again. Words come from assign.ts.
import { codeOf, type FreeTech, type FreeTechs } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { assignTech, readFreeTechs } from "../api";
import { failureView } from "../assign";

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
  onOpen: () => void;
  /** Opens the list for a job the drawer is just opening on (Assign tech in its row, B345). */
  onOpenFor: (jobId: string) => void;
  onBack: () => void;
  onPick: (techId: string) => void;
  onAssign: (allowOverlap: boolean) => void;
  onPickAnother: () => void;
}

type Send = { businessId: string; jobId: string; techId: string; allowOverlap: boolean };

export function useChooseTech(businessId: string | null, jobId: string | null): ChooseTechView {
  const client = useQueryClient();
  // The job the list is open for.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ code: string | null; send: Send } | null>(null);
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

  // An answer can come after the list opened for another job: it acts only on its own job's list.
  const listJob = useRef<string | null>(null);
  useEffect(() => {
    listJob.current = open ? jobId : null;
  }, [open, jobId]);

  // The jobs with a call on its way. Set at once, before React shows the call as pending: two
  // quick presses send one call.
  const inFlight = useRef(new Set<string>());
  const assign = useMutation({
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
      if (send.jobId !== listJob.current) return;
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

  const fire = (send: Send) => {
    if (inFlight.current.has(send.jobId)) return;
    inFlight.current.add(send.jobId);
    assign.mutate(send);
  };

  const openList = (id: string) => {
    reset();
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
    sending: assign.isPending && assign.variables.jobId === jobId,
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
      if (businessId === null || jobId === null || pickedId === null) return;
      fire({ businessId, jobId, techId: pickedId, allowOverlap });
    },
    onPickAnother: () => {
      setBusy(false);
      setPickedId(null);
    },
  };
}
