// The tech's own active job and its one next step (F3). The API keeps the legal order. With no
// network the move is saved and sent later, and the job shows from its saved copy (F15, B94).
import {
  doublePress,
  isRefused,
  type JobStatus,
  type MovableStatus,
  moveJobStatus,
  orRefused,
  type StatusPoint,
  unlessRefused,
} from "@jovi/shared";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { ApiFailure, api, useSignedIn } from "../../auth";
import { readSavedJobWork, scheduleKey, showMovedRow } from "../../my-schedule";
import { useAppActive } from "../../shell";
import { type MoveOrSave, moveOrSave, pendingMove, trySave } from "../close-outbox";
import { jobWorkReadOptions } from "../job-details";
import { type HeldWork, keepHeld, showMovedJob, workKey, workKeyFor } from "../moved-job";
import { answerDenied, answerExplainer, type MovePlan, moveBody, planMove } from "../status-point";
import { afterMove } from "../work";
import { phoneLocation } from "./phone-location";
import { sendRound, useCloseOutbox } from "./use-close-outbox";

/** A location view shown in place of the job, and the move it waits for. */
export type LocationView = { kind: "explainer" | "denied"; to: MovableStatus } | null;

/** By then the message to the customer was tried, and the job says if it failed (B686). */
const MESSAGE_TRIED_MS = 15_000;

/** `reads` false: only moves the job. Today has its own read of it (use-tech-day.ts). */
export function useJobWork(businessId: string, jobId: string, reads = true) {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const queue = useCloseOutbox();
  const isActive = useAppActive();
  const [moved, setMoved] = useState<MoveOrSave | null>(null);
  const [locationView, setLocationView] = useState<LocationView>(null);
  /** Where the API put the job last, for a page with its own read of it. */
  const [movedTo, setMovedTo] = useState<JobStatus | null>(null);
  const [reading, setReading] = useState(false);
  const [presses] = useState(doublePress);
  const queryKey = workKeyFor(userId, businessId, jobId);
  const read = useQuery({
    queryKey,
    queryFn: userId
      ? async () => {
          const answer = await orRefused(() => readSavedJobWork(userId, businessId, jobId));
          return keepHeld(queryClient.getQueryData<HeldWork>(queryKey), answer);
        }
      : skipToken,
    // While the page is open, a 404 shows "gone" before any held data (../screen-state.ts).
    ...jobWorkReadOptions,
    // Back in front: read again at once.
    enabled: reads && isActive,
  });

  const { refetch } = read;
  const work = unlessRefused(read.data)?.value;
  const isJustOnTheWay = reads && moved?.kind === "moved" && work?.job.status === "on_the_way";
  useEffect(() => {
    if (!isJustOnTheWay) return;
    const timer = setTimeout(() => void refetch(), MESSAGE_TRIED_MS);
    return () => clearTimeout(timer);
  }, [isJustOnTheWay, refetch]);

  const newMove = (to: MovableStatus, location?: StatusPoint) => ({
    key: randomUUID(),
    businessId,
    jobId,
    body: moveBody(businessId, to, userId ?? null, location),
  });
  const answered = (outcome: MoveOrSave) => {
    setMoved(outcome);
    if (outcome.kind === "moved" || outcome.kind === "saved") presses.stepDone(jobId);
  };
  const move = useMutation({
    // The point is read before the move and kept nowhere else (F3, 8.6).
    mutationFn: async ({ to, location }: { to: MovableStatus; location?: StatusPoint }) => {
      const entry = newMove(to, location);
      // A move of this job already waits: this one goes behind it, in order (F15).
      if (queue && pendingMove(queue.items, jobId)) {
        // Not saved (locked keychain): the screen says offline, as with no network.
        const saved = await trySave(queue.outbox, { ...entry, kind: "move" });
        answered({ kind: saved ? "saved" : "offline" });
        if (saved) sendRound(queue.outbox, queryClient);
        return;
      }
      const result = await api.call(moveJobStatus, { params: { jobId }, body: entry.body });
      const step = afterMove(result);
      answered(queue ? await moveOrSave(result, entry, queue.outbox) : step.outcome);
      const { job } = step;
      if (job) {
        setMovedTo(job.status);
        await showMovedJob(queryClient, queryKey, job);
        await showMovedRow(queryClient, job);
      }
      if (step.reread) {
        void queryClient.invalidateQueries({ queryKey: scheduleKey });
        await queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) });
      }
    },
  });

  const follow = (to: MovableStatus, plan: MovePlan) => {
    setLocationView(
      plan.kind === "explainer" || plan.kind === "denied" ? { kind: plan.kind, to } : null,
    );
    if (plan.kind === "send") move.mutate({ to, location: plan.location });
  };
  // Reading the phone can take up to 5 s: the button shows busy meanwhile.
  const withReading = async (to: MovableStatus, next: () => Promise<MovePlan>) => {
    setReading(true);
    try {
      follow(to, await next());
    } finally {
      setReading(false);
    }
  };
  const location = {
    view: locationView,
    /** The phone's back button: nothing is asked and nothing moves. */
    cancel: () => setLocationView(null),
    explainer: (answer: "continue" | "not_now") => {
      if (locationView)
        void withReading(locationView.to, () => answerExplainer(answer, phoneLocation));
    },
    denied: (answer: "continue_without" | "open_settings") => {
      if (!locationView) return;
      follow(
        locationView.to,
        answerDenied(answer, () => void Linking.openSettings()),
      );
    },
  };

  // A held refusal says more than the read after it that got no answer.
  const failure = read.error instanceof ApiFailure ? read.error.code : null;
  const errorCode = isRefused(read.data) ? read.data.refused : failure;
  const pending = pendingMove(queue?.items ?? [], jobId);
  return {
    work: { data: work, isPending: read.isPending, refetch: read.refetch },
    /** The Job status Offline card while a move of this job waits; its status sets the next step. */
    pending,
    errorCode,
    moveTo: (to: MovableStatus) => {
      if (!presses.isSecond(jobId)) void withReading(to, () => planMove(to, phoneLocation));
    },
    /** True right after a step: for Close the job, which takes the place of I'm here. */
    isSecondPress: () => presses.isSecond(jobId),
    moving: reading || move.isPending,
    moved,
    movedTo,
    location,
  };
}
