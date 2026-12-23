// The form of one open row (B474): typed value, its checks, one save at a time, what went wrong.
import type { ApiError } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";
import { type TextKey, t } from "../../../i18n";
import { type FieldErrors, fieldErrors } from "../business-details";
import type { OpenRow } from "./use-open-row";

export type SaveAnswer =
  | { kind: "saved" }
  | { kind: "fields"; errors: FieldErrors }
  | { kind: "failed"; line: TextKey };

/** A failed save in words: a line under its field when the API names one, else under the row. */
export function saveProblem(result: { status?: number; error: ApiError["error"] }): SaveAnswer {
  const errors = fieldErrors(result.error.details ?? []);
  if (result.error.code === "validation_failed" && Object.keys(errors).length > 0) {
    return { kind: "fields", errors };
  }
  return {
    kind: "failed",
    line: result.status === undefined ? "settings.network" : "settings.saveFailed",
  };
}

export type RowForm<T> = {
  value: T;
  change: (value: T) => void;
  /** The words under a wrong field. */
  errorOf: (field: string) => string | undefined;
  failure: TextKey | null;
  /** A save is on its way: the fields are read-only. */
  busy: boolean;
  submit: () => Promise<void>;
};

export function useRowForm<T>({
  row,
  start,
  isSame,
  hasDraft = false,
  check = () => ({}),
  send,
}: {
  row: OpenRow;
  /** The saved value when the row opened; a later background read never changes what is typed. */
  start: T;
  isSame: (a: T, b: T) => boolean;
  /** Text typed beside the value (a search): not sent, but another Edit must not drop it. */
  hasDraft?: boolean;
  check?: (value: T) => FieldErrors;
  send: (value: T) => Promise<SaveAnswer>;
}): RowForm<T> {
  const [first] = useState(start);
  const [value, setValue] = useState(start);
  const [isChecked, setChecked] = useState(false);
  const [problem, setProblem] = useState<Exclude<SaveAnswer, { kind: "saved" }> | null>(null);
  const [busy, setBusy] = useState(false);
  // A ref: a second press can come before React draws the first.
  const sending = useRef(false);
  const isChanged = !isSame(first, value);
  const { markChanged } = row;
  const hasUnsaved = isChanged || hasDraft;
  useEffect(() => markChanged(hasUnsaved), [markChanged, hasUnsaved]);

  const errors: FieldErrors = {
    ...(isChecked ? check(value) : {}),
    ...(problem?.kind === "fields" ? problem.errors : {}),
  };

  const submit = async () => {
    if (sending.current) return;
    if (!isChanged) return row.close();
    setChecked(true);
    setProblem(null);
    if (Object.keys(check(value)).length > 0) return;
    sending.current = true;
    setBusy(true);
    const answer = await send(value);
    sending.current = false;
    setBusy(false);
    if (answer.kind === "saved") return row.close();
    setProblem(answer);
  };

  return {
    value,
    change: (next) => {
      // What is on its way is what the row closes with.
      if (sending.current) return;
      setProblem(null);
      setValue(next);
    },
    errorOf: (field) => {
      const line = errors[field];
      return line && t(line);
    },
    failure: problem?.kind === "failed" ? problem.line : null,
    busy,
    submit,
  };
}
