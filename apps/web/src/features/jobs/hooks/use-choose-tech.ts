// Who can take it in the job panel (B374, before: Choose a tech, B255): the free techs, asked when
// the job opens, and the assign call. A 409 tech_busy opens the Tech busy check; other failures show
// the Assign error banner and read the list again. Words come from assign.ts.
// A job a tech holds is moved by the same list, after Change (B789): Move, or Take back.
// An assign that fails once its job's panel is closed is kept in `late`, for the page (B443).
import { ApiFailure, codeOf, type FreeTech, type FreeTechs, type JobListItem } from "@jovi/shared";
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSentMessage } from "../../ui";
import { assignTech, moveJob, readFreeTechs, readJobDetail } from "../api";
import { failureView, type Holder, isHeld, isUnderway } from "../assign";
import { jobTitle } from "../jobs";
import { useLateAssigns } from "./use-late-assigns";
import type { LateFailure } from "./use-late-failures";

/** The techs: loading, failed (with Try again), or the API's answer. */
export type TechList =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; free: FreeTechs };

/** A yes that is waited for: `holder` is on the way or there, or the job is left with nobody. */
export type AskMove = { techId: string | null; holder: Holder };

export interface MoveView {
  /** Change was pressed: the list is there to move the job. */
  isOpen: boolean;
  asking: AskMove | null;
  onChange: () => void;
  onKeep: () => void;
  onTakeBack: () => void;
  onYes: () => void;
  onNo: () => void;
}

export interface ChooseTechView {
  /** The panel has Who can take it. */
  shown: boolean;
  list: TechList;
  /** The Tech busy check is up for this tech. */
  busy: FreeTech | null;
  /** "Couldn't assign the job" banner; Try again only when no answer came. */
  failure: { reason: string; isMove: boolean; onRetry?: () => void } | null;
  sending: boolean;
  /** Assigns that failed after their panel closed: one per job, newest first. */
  late: LateFailure[];
  onAssign: (techId: string) => void;
  onAssignAnyway: () => void;
  onPickAnother: () => void;
  /** Null: no tech holds the job, or the person may not move it. */
  move: MoveView | null;
}

type Send = {
  businessId: string;
  jobId: string;
  /** Kept with the call: the job may leave the table before its answer. */
  jobTitle: string;
  /** What the page says once it went through; null when nobody got the job. */
  names: { what: string; tech: string } | null;
  allowOverlap: boolean;
} & (
  | { isMove: false; techId: string }
  /** `techId` null: taken back, to nobody. `from`: who had the job when the person pressed. It is read
   * again first and must still be so. */
  | { isMove: true; techId: string | null; from: Holder }
);

/** The API's word for a job that is not as the panel shows it. */
const CHANGED = "illegal_status_change";

async function sendOne(send: Send): Promise<AskMove | null> {
  const { businessId, jobId, allowOverlap } = send;
  if (!send.isMove) {
    await assignTech(businessId, jobId, send.techId, allowOverlap);
    return null;
  }
  const { techId, from } = send;
  const { status, techId: holderId } = await readJobDetail(businessId, jobId);
  if (!isHeld(status) || holderId !== from.techId) throw new ApiFailure(CHANGED);
  // The tech went on since the person looked: they say yes to that too.
  if (status !== from.status && isUnderway(status)) {
    return { techId, holder: { status, techId: holderId } };
  }
  await moveJob(businessId, jobId, techId, allowOverlap);
  return null;
}

const ASSIGN_KEY = ["jobs", "assign"];

/** `job` is the one the panel is open on; `waits`: it waits for a tech and the person may assign; `holder`:
 * a tech has it and the person may move it. */
export function useChooseTech(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType" | "customerName"> | null,
  waits: boolean,
  holder: Holder | null = null,
  /** The person may move a job a tech holds. */
  canMove = false,
): ChooseTechView {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  /** The send the API said "busy" to. */
  const [busy, setBusy] = useState<Send | null>(null);
  const [failure, setFailure] = useState<{ code: string | null; send: Send } | null>(null);
  const { late, add: addLate } = useLateAssigns(businessId, jobId);
  const sent = useSentMessage(businessId, jobId);
  const [isChanging, setIsChanging] = useState(false);
  const [asking, setAsking] = useState<AskMove | null>(null);
  const isMove = holder !== null;
  const asks = (waits || (isMove && isChanging)) && businessId !== null && jobId !== null;

  const free = useQuery({
    queryKey: ["jobs", "free-techs", businessId, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: asks,
    staleTime: 0,
    // Tech names leave memory with the panel.
    gcTime: 0,
  });

  const reset = () => {
    setBusy(null);
    setFailure(null);
    setIsChanging(false);
    setAsking(null);
  };

  const openMoveList = () => {
    reset();
    setIsChanging(true);
  };

  // Another job in the panel, or none, starts clean, set during render so B never shows A's check.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    reset();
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
    mutationFn: sendOne,
    onSettled: (_answer, _error, send) => {
      inFlight.current.delete(send.jobId);
    },
    onSuccess: (ask, send) => {
      const isOpen = send.jobId === openJob.current;
      if (isOpen) {
        if (ask) setAsking(ask);
        else reset();
      } else if (ask) addLate({ code: CHANGED, send });
      if (!ask && !send.names) sent.clear();
      else if (!ask && send.names) {
        // No Change when its panel closed since, or for who may only assign: there is no list to open.
        const onChange = isOpen && canMove ? openMoveList : undefined;
        sent.say({ businessId: send.businessId, ...send.names, onChange });
      }
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error, send) => {
      const code = codeOf(error);
      if (send.jobId !== openJob.current) {
        addLate({ code, send });
        void client.invalidateQueries({ queryKey: ["jobs"] });
        return;
      }
      if (code === "tech_busy" && !send.allowOverlap) {
        setBusy(send);
        return;
      }
      setBusy(null);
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
  const sendTo = (what: { techId: string } | { techId: string | null; from: Holder }) => {
    if (businessId === null || job === null) return;
    const tech = free.data?.techs.find((one) => one.id === what.techId);
    const names = tech ? { what: job.customerName ?? job.jobType.name, tech: tech.name } : null;
    const base = { businessId, jobId: job.id, jobTitle: jobTitle(job), names, allowOverlap: false };
    fire("from" in what ? { ...base, ...what, isMove: true } : { ...base, ...what, isMove: false });
  };

  const list: TechList = free.data
    ? { state: "ready", free: free.data }
    : free.isError
      ? { state: "error", onRetry: () => void free.refetch() }
      : { state: "loading" };

  const failed = failureView(failure, fire);
  return {
    shown: asks,
    list,
    busy: (asks && free.data?.techs.find((tech) => tech.id === busy?.techId)) || null,
    failure: failed && { ...failed, isMove: failure?.send.isMove === true },
    sending: jobId !== null && waiting.includes(jobId),
    late,
    onAssign: (techId) => {
      if (holder && isUnderway(holder.status)) setAsking({ techId, holder });
      else sendTo(holder ? { techId, from: holder } : { techId });
    },
    onAssignAnyway: () => {
      if (busy) fire({ ...busy, allowOverlap: true });
    },
    onPickAnother: () => setBusy(null),
    move: holder && {
      isOpen: isChanging,
      // A question about a tech who no longer has the job is over.
      asking: asking?.holder.techId === holder.techId ? asking : null,
      onChange: openMoveList,
      onKeep: reset,
      onTakeBack: () => setAsking({ techId: null, holder }),
      onYes: () => {
        setAsking(null);
        if (asking) sendTo({ techId: asking.techId, from: asking.holder });
      },
      onNo: () => setAsking(null),
    },
  };
}
