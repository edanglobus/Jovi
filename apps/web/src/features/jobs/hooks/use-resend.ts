// Resend to (B297): the banner's Resend opens the tech list in the drawer; the owner picks
// techs, then sendOffers with those techIds, one call per job at a time. Sent: back to the job and every
// ["jobs"] query reads again. A 400 marks the refused rows; no answer shows Try again in the
// list; other failures go back to the job with the banner's words (offers.ts).
// A refusal acts only on the list it was sent from; one that worked closes any list of its job.
// A refusal after that one went is said on the job, or on the page (`late`, B587).
// One that may have been sent is said in the open list too, before a second push.
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
import type { ApiResult, JobListItem } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useActionKeys } from "../../ui";
import { readFreeTechs, resendTo } from "../api";
import { jobTitle } from "../jobs";
import { lateResend, mayBeSent, type ResendOutcome, resendOutcome } from "../offers";
import { refusedTechIds } from "../resend";
import type { TechList } from "./use-choose-tech";
import type { LateFailure } from "./use-late-failures";
import { type LateSend, useLateSaves } from "./use-late-saves";
import { useOnePerJob } from "./use-one-per-job";
import { useVisit } from "./use-visit";

export interface ResendView {
  /** The drawer shows the Resend to list instead of the job. */
  open: boolean;
  list: TechList;
  picked: readonly string[];
  /** Techs the API refused in the last send: shown off. */
  refused: readonly string[];
  /** No answer came: "Couldn't resend" with Try again (the same techIds). */
  failure: { message: string; onRetry: () => void } | null;
  sending: boolean;
  /** The banner's words after a failure that closed the list, for the open job only. */
  outcome: ResendOutcome | null;
  /** The open job's older Resend worked after its list went. */
  sentLate: boolean;
  /** The open job's older Resend, refused after its list went. */
  notice: { title: string; body: string } | null;
  /** That notice, for the list itself: only when the older one may have been sent. */
  listNotice: { title: string; body: string } | null;
  /** The same for other jobs: for the page's banners. */
  late: LateFailure[];
  onOpen: () => void;
  onCancel: () => void;
  onPick: (techId: string) => void;
  /** Sends the picked ids, already in row order. */
  onSend: (techIds: string[]) => void;
}

type ApiError = Extract<ApiResult<unknown>, { ok: false }>["error"];
type Send = LateSend & { techIds: string[] };
/** `visit`: the opening of the list it was sent from. */
type Sent = Send & { visit: number };

/** What one Idempotency-Key stands for (B698): these techs, from one opening of the list. */
const wish = ({ jobId, techIds, visit }: Sent) => [jobId, visit, techIds.toSorted()];

/** The sent techs a 400 names. */
const refusedIn = ({ code, details }: ApiError, techIds: string[]): string[] =>
  code === "validation_failed" ? refusedTechIds(details, techIds) : [];

export function useResend(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType"> | null,
): ResendView {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  // The job the list is open for; another job (or none) closes it.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [noAnswer, setNoAnswer] = useState<Send | null>(null);
  const [closedWith, setClosedWith] = useState<{ jobId: string; outcome: ResendOutcome } | null>(
    null,
  );
  const [sentLateFor, setSentLateFor] = useState<string | null>(null);
  const open = openFor !== null && openFor === jobId && businessId !== null;

  const free = useQuery({
    queryKey: ["jobs", "resend-techs", businessId, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: open,
    staleTime: 0,
    // Tech names leave memory once the list closes.
    gcTime: 0,
  });

  const visit = useVisit(jobId);
  const older = useLateSaves<LateSend & { namesTech: boolean }>(businessId, jobId, (send, code) =>
    lateResend(send.jobTitle, code, send.namesTech),
  );

  const clear = () => {
    setOpenFor(null);
    setPicked([]);
    setRefused([]);
    setNoAnswer(null);
  };
  // Set during render, so the same job opened again shows the job and not its old list.
  if (openFor !== null && openFor !== jobId) clear();
  if (sentLateFor !== null && sentLateFor !== jobId) setSentLateFor(null);
  const close = () => {
    visit.next();
    clear();
  };
  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });

  /** Its list went. A refusal leaves a newer list as it is; one that worked closes it, or a second
   * press would push the offer twice. */
  const landLate = (result: ApiResult<unknown>, { techIds, ...send }: Send) => {
    readAgain();
    if (result.ok) {
      if (!older.isOpen(send.jobId)) return;
      close();
      setSentLateFor(send.jobId);
      return;
    }
    older.fail(
      { ...send, namesTech: refusedIn(result.error, techIds).length > 0 },
      result.error.code,
    );
  };

  /** What the answer does to its own list. */
  const land = (result: ApiResult<unknown>, send: Send) => {
    if (result.ok) {
      close();
      readAgain();
      return;
    }
    const { code } = result.error;
    const ids = refusedIn(result.error, send.techIds);
    const outcome = resendOutcome(code);
    if (ids.length > 0) {
      setRefused((all) => [...all, ...ids]);
      setPicked((all) => all.filter((id) => !ids.includes(id)));
    } else if (outcome.tryAgain) {
      setNoAnswer(send);
    } else {
      close();
      setClosedWith({ jobId: send.jobId, outcome });
      if (outcome.readAgain) readAgain();
    }
  };

  const calls = useOnePerJob();
  const keys = useActionKeys();
  const resend = useMutation({
    mutationFn: async (send: Sent) => {
      const key = keys.keyFor(wish(send));
      const result = await resendTo(send.businessId, send.jobId, send.techIds, key);
      if (result.ok) keys.done(wish(send));
      return result;
    },
    onSettled: (_result, _error, send) => calls.end(send.jobId),
    onSuccess: (result, { visit: sentIn, ...send }) =>
      sentIn === visit.now() ? land(result, send) : landLate(result, send),
  });

  const fire = (send: Send) => {
    if (!calls.start(send.jobId)) return;
    setNoAnswer(null);
    older.forget();
    resend.mutate({ ...send, visit: visit.now() });
  };

  const list: TechList = free.data
    ? { state: "ready", free: free.data }
    : free.isError
      ? { state: "error", onRetry: () => void free.refetch() }
      : { state: "loading" };

  return {
    open,
    list,
    picked,
    refused,
    failure: noAnswer
      ? { message: resendOutcome(null).message, onRetry: () => fire(noAnswer) }
      : null,
    sending: calls.isWaiting(jobId),
    outcome: closedWith !== null && closedWith.jobId === jobId ? closedWith.outcome : null,
    sentLate: sentLateFor !== null && sentLateFor === jobId,
    notice: older.notice,
    listNotice: older.failedWith && mayBeSent(older.failedWith.code) ? older.notice : null,
    late: older.late,
    onOpen: () => {
      if (jobId === null) return;
      close();
      setClosedWith(null);
      setSentLateFor(null);
      setOpenFor(jobId);
    },
    onCancel: close,
    onPick: (techId) =>
      setPicked((all) =>
        all.includes(techId) ? all.filter((id) => id !== techId) : [...all, techId],
      ),
    onSend: (techIds) => {
      if (businessId === null || job === null || techIds.length === 0) return;
      fire({ businessId, jobId: job.id, jobTitle: jobTitle(job), techIds });
    },
  };
}
