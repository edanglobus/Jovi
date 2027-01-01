// What is typed on an estimate or an invoice (B334, B562), over the saved one it started from: a
// background read never changes it.
import type { PricedForm, PricedFormLine, PricedFormProblem } from "@jovi/shared";
import { useRef, useState } from "react";
import { useFieldFocus } from "./use-field-focus";

type Typed<Form, Saved> = { form: Form; base: Saved | null };
type Problems<Field extends string> = Partial<Record<Field, PricedFormProblem>>;
type Check<Body, Field extends string> =
  | { ok: true; body: Body }
  | { ok: false; problems: Problems<Field> };

export function useTypedForm<Form extends PricedForm, Saved, Body, Field extends string>({
  saved,
  formOf,
  isChanged,
  check,
}: {
  /** The saved one as last read; null: none yet. */
  saved: Saved | null;
  formOf: (saved: Saved | null) => Form;
  isChanged: (form: Form, saved: Saved | null) => boolean;
  check: (form: Form) => Check<Body, Field>;
}) {
  // The ref is what an action reads after its waits; the state draws it.
  const [typed, drawTyped] = useState<Typed<Form, Saved> | null>(null);
  const now = useRef<Typed<Form, Saved> | null>(null);
  const setTyped = (next: Typed<Form, Saved> | null) => {
    now.current = next;
    drawTyped(next);
  };
  const [problems, setProblems] = useState<Problems<Field>>({});
  const { focusOn, root } = useFieldFocus();

  const base = typed ? typed.base : saved;
  const form = typed ? typed.form : formOf(saved);
  const change = (parts: Partial<Form>) => {
    const next = { ...form, ...parts };
    setTyped(isChanged(next, base) ? { form: next, base } : null);
  };

  return {
    root,
    form,
    base,
    problems,
    /** Something is typed that isn't saved. */
    changed: typed !== null,
    /** The same after a wait: what is typed right now. */
    typedNow: () => now.current,
    /** The body to send; null when a field has a problem, which then says so and gets the focus. */
    checked: (sent: Form): Body | null => {
      const answer = check(sent);
      setProblems(answer.ok ? {} : answer.problems);
      if (answer.ok) return answer.body;
      focusOn(Object.keys(answer.problems)[0] ?? "");
      return null;
    },
    /**
     * `answer` is the saved one now; text typed since `sent` went out stays. `isAsTyped`: after a save nobody
     * pressed all of it stays as it was typed, so no field changes under the person's hands (B959).
     */
    landed: (answer: Saved, sent?: Form, isAsTyped = false) => {
      const typedNow = now.current;
      const stays = typedNow && (isAsTyped || typedNow.form !== sent);
      setTyped(stays ? { form: typedNow.form, base: answer } : null);
    },
    /** What is typed goes: the saved one shows. */
    drop: () => {
      setTyped(null);
      setProblems({});
    },
    onField: (field: Field, parts: Partial<Form>) => {
      change(parts);
      setProblems(({ [field]: _fixed, ...rest }) => rest as Problems<Field>);
    },
    /** An item came or went: `focus` is the item whose text gets the focus. */
    onLines: (lines: PricedFormLine[], focus: number) => {
      change({ lines } as Partial<Form>);
      // The items' numbers moved, so their problems are asked again on the next save.
      setProblems(
        (old) =>
          Object.fromEntries(
            Object.entries(old).filter(([field]) => !field.startsWith("lines.")),
          ) as Problems<Field>,
      );
      focusOn(`lines.${focus}.text`);
    },
  };
}
