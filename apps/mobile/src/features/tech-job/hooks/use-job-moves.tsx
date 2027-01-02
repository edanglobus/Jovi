// The next step pressed in a list of Today (B924, B925): a button or a swipe, one at a time.
import { doublePress } from "@jovi/shared";
import { FormNote } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import type { JobMove } from "../../job-steps";
import { jobNotes } from "../components/JobActions";
import { LocationQuestions } from "../components/LocationQuestions";
import { useMoveThere } from "./use-move-there";

export function useJobMoves(): {
  move: (one: JobMove) => void;
  /** The job whose step is on its way: its row says so. */
  movingId: string | null;
  /** What the last one answered when it needs words, and the questions about the location. */
  view: ReactElement | null;
} {
  const [last, setLast] = useState<{ one: JobMove; count: number } | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const isBusy = useRef(false);
  const [presses] = useState(doublePress);
  const onBusy = useCallback((busy: boolean) => {
    isBusy.current = busy;
    setIsMoving(busy);
  }, []);
  return {
    move: (one) => {
      // Two presses before the first one answers are one.
      if (isBusy.current || presses.isSecond(one.jobId)) return;
      onBusy(true);
      setLast((before) => ({ one, count: (before?.count ?? 0) + 1 }));
    },
    movingId: isMoving && last ? last.one.jobId : null,
    view: last && (
      <Move key={last.count} one={last.one} onBusy={onBusy} onDone={presses.stepDone} />
    ),
  };
}

interface MoveProps {
  one: JobMove;
  onBusy: (busy: boolean) => void;
  /** Only when it worked: after a refusal the next press is a new try. */
  onDone: (jobId: string) => void;
}

function Move({ one, onBusy, onDone }: MoveProps) {
  const client = useQueryClient();
  const { onStep, moving, moved, hasLinkFailed, questions } = useMoveThere(one);
  const start = useRef<typeof onStep | null>(onStep);
  useEffect(() => {
    start.current?.(one.to);
    // Once, whatever React does with this effect: a step is never sent twice.
    start.current = null;
  }, [one.to]);

  const isAsking = questions.location.view !== null;
  const isStarting = useRef(one.to !== "close");
  useEffect(() => {
    // The first draw comes before the step was started: it is not done yet.
    // An answer so fast that no draw said it was moving is done too.
    if (!isStarting.current || moved) onBusy(moving || isAsking);
    isStarting.current = false;
  }, [moving, isAsking, moved, onBusy]);
  const isDone = moved?.kind === "moved" || moved?.kind === "saved";
  useEffect(() => {
    if (isDone) onDone(one.jobId);
  }, [isDone, onDone, one.jobId]);
  // The board and the schedule read the job where it stands now.
  const hasMoved = moved?.kind === "moved" || moved?.kind === "reload";
  useEffect(() => {
    if (hasMoved) void client.invalidateQueries();
  }, [client, hasMoved]);

  return (
    <>
      {jobNotes(moved, false, hasLinkFailed).map(({ text, isError }) => (
        <FormNote key={text} {...(isError ? { tone: "error" } : { announce: true })}>
          {text}
        </FormNote>
      ))}
      <LocationQuestions {...questions} />
    </>
  );
}
