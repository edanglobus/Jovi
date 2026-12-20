// Resend to (B297): the banner's Resend opens the tech list in the drawer; the owner picks
// techs, then sendOffers with those techIds, one call at a time. Sent: back to the job and every
// ["jobs"] query reads again. A 400 marks the refused rows; no answer shows Try again in the
// list; other failures go back to the job with the banner's words (offers.ts).
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
import type { ApiResult } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { readFreeTechs, resendTo } from "../api";
import { type ResendOutcome, resendOutcome } from "../offers";
import { refusedTechIds } from "../resend";
import type { TechList } from "./use-choose-tech";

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
  onOpen: () => void;
  onCancel: () => void;
  onPick: (techId: string) => void;
  /** Sends the picked ids, already in row order. */
  onSend: (techIds: string[]) => void;
}

type Send = { businessId: string; jobId: string; techIds: string[] };

export function useResend(businessId: string | null, jobId: string | null): ResendView {
  const client = useQueryClient();
  // The job the list is open for; another job (or none) closes it.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [noAnswer, setNoAnswer] = useState<Send | null>(null);
  const [closedWith, setClosedWith] = useState<{ jobId: string; outcome: ResendOutcome } | null>(
    null,
  );
  const open = openFor !== null && openFor === jobId && businessId !== null;

  const free = useQuery({
    queryKey: ["jobs", "resend-techs", businessId, jobId],
    queryFn: () => readFreeTechs(businessId as string, jobId as string),
    enabled: open,
    staleTime: 0,
    // Tech names leave memory once the list closes.
    gcTime: 0,
  });

  const close = () => {
    setOpenFor(null);
    setPicked([]);
    setRefused([]);
    setNoAnswer(null);
  };

  const settled = (result: ApiResult<unknown>, send: Send) => {
    if (send.jobId !== jobId) return;
    if (result.ok) {
      close();
      void client.invalidateQueries({ queryKey: ["jobs"] });
      return;
    }
    const { code, details } = result.error;
    const outcome = resendOutcome(code);
    const ids = code === "validation_failed" ? refusedTechIds(details, send.techIds) : [];
    if (ids.length > 0) {
      setRefused((all) => [...all, ...ids]);
      setPicked((all) => all.filter((id) => !ids.includes(id)));
    } else if (outcome.tryAgain) {
      setNoAnswer(send);
    } else {
      close();
      setClosedWith({ jobId: send.jobId, outcome });
      if (outcome.readAgain) void client.invalidateQueries({ queryKey: ["jobs"] });
    }
  };

  // Set at once, before React shows the call as pending: two quick presses send one call.
  const inFlight = useRef(false);
  const resend = useMutation({
    mutationFn: (send: Send) => resendTo(send.businessId, send.jobId, send.techIds),
    onSettled: () => {
      inFlight.current = false;
    },
    onSuccess: settled,
  });

  const fire = (send: Send) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setNoAnswer(null);
    resend.mutate(send);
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
    sending: resend.isPending,
    outcome: closedWith !== null && closedWith.jobId === jobId ? closedWith.outcome : null,
    onOpen: () => {
      if (jobId === null) return;
      close();
      setClosedWith(null);
      setOpenFor(jobId);
    },
    onCancel: close,
    onPick: (techId) =>
      setPicked((all) =>
        all.includes(techId) ? all.filter((id) => id !== techId) : [...all, techId],
      ),
    onSend: (techIds) => {
      if (businessId === null || jobId === null || techIds.length === 0) return;
      fire({ businessId, jobId, techIds });
    },
  };
}
