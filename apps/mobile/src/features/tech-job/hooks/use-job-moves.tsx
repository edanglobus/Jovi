// The next step pressed in a list of Today (B924, B925): a button or a swipe, one at a time.
import { FormNote } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useRef, useState } from "react";
import type { JobMove } from "../../job-steps";
import { jobNotes } from "../components/JobActions";
import { LocationQuestions } from "../components/LocationQuestions";
import { useMoveThere } from "./use-move-there";

export function useJobMoves(): {
  move: (one: JobMove) => void;
  /** What the last one answered when it needs words, and the questions about the location. */
  view: ReactElement | null;
} {
  const [last, setLast] = useState<{ one: JobMove; count: number } | null>(null);
  const isBusy = useRef(false);
  const onBusy = (busy: boolean) => {
    isBusy.current = busy;
  };
  return {
    move: (one) => {
      // Two presses before the first one answers are one.
      if (isBusy.current) return;
      isBusy.current = true;
      setLast((before) => ({ one, count: (before?.count ?? 0) + 1 }));
    },
    view: last && <Move key={last.count} one={last.one} onBusy={onBusy} />,
  };
}

function Move({ one, onBusy }: { one: JobMove; onBusy: (busy: boolean) => void }) {
  const client = useQueryClient();
  const { onStep, moving, moved, hasLinkFailed, questions } = useMoveThere(one);
  const start = useRef<typeof onStep | null>(onStep);
  useEffect(() => {
    start.current?.(one.to);
    // Once, whatever React does with this effect: a step is never sent twice.
    start.current = null;
  }, [one.to]);

  const isAsking = questions.location.view !== null;
  useEffect(() => onBusy(moving || isAsking), [moving, isAsking, onBusy]);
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
