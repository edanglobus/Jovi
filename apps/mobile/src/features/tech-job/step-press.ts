// The one next step of a job a person does themselves, on the tech's page and on the owner's own job (B903).
import type { JobStatus } from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import type { jobCloseState } from "./close-outbox";
import type { useJobWork } from "./hooks/use-job-work";
import { jobButtons, type NextStep } from "./work";

type Moves = Pick<ReturnType<typeof useJobWork>, "pending">;

/** A saved move is where the person is: its status sets the steps and the next step. */
export function stepNow(input: {
  status: JobStatus;
  pending: Moves["pending"];
  saved: ReturnType<typeof jobCloseState>;
  mayClose: boolean;
}) {
  const status = input.pending?.status ?? input.status;
  const { step } = jobButtons(
    status,
    input.mayClose,
    input.saved.hideClose,
    input.pending !== null,
  );
  return { status, step };
}

const WORDS: Partial<Record<NextStep["to"], TextKey>> = { arrived: "jobPage.imHere" };

/** The button's words in the new look. */
export const stepWords = ({ to, label }: NextStep): string => t(WORDS[to] ?? label);
