// The fields New job and Add a job (B436) share: changing the draft, the problems beside the fields and the
// part under "Add price". Rules live in ../form.ts and ../when.ts; this only wires them to React.
import type { JobType } from "@jovi/shared";
import { useCallback, useState } from "react";
import { t } from "../../../i18n";
import {
  type FieldErrors,
  formProblems,
  isMoreOpen,
  moreAfterEdit,
  moreAfterProblems,
  type NewJobDraft,
  withJobType,
  withPickedType,
} from "../form";
import { chooseNow } from "../when";
import type { useJobTypes } from "./use-job-types";

/** The error path (as in the request body) of a draft key with another name. */
const PATHS: Partial<Record<keyof NewJobDraft, string>> = {
  aptNote: "address",
  price: "quotedPriceCents",
  tax: "taxBasisPoints",
};

export function useFormFields(input: {
  draft: NewJobDraft | null;
  /** From `useDraft`: answers the draft before; null when nothing changed. */
  change: (edit: (current: NewJobDraft) => NewJobDraft) => NewJobDraft | null;
  jobTypes: ReturnType<typeof useJobTypes>;
  /** Add a job: Price is in the part under one link. */
  isOwn?: boolean;
  /** New job's one page (B1033): a yes or no is a switch there. */
  hasSwitches?: boolean;
}) {
  const { draft, change, jobTypes, isOwn = false, hasSwitches = false } = input;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  /** null: not pressed yet, so the open part is open only with something typed in it. */
  const [morePressed, setMorePressed] = useState<boolean | null>(null);

  const jobType = jobTypes.data?.find((type) => type.id === draft?.jobTypeId);

  /** Changes the draft; the problems at these paths (as in the request body) go. */
  const edit = useCallback(
    (next: (current: NewJobDraft) => NewJobDraft, clears: readonly string[] = []) => {
      const before = change(next);
      if (!before) return;
      setMorePressed((pressed) => moreAfterEdit(pressed, before, isOwn));
      setErrors((current) =>
        Object.fromEntries(Object.entries(current).filter(([path]) => !clears.includes(path))),
      );
    },
    [change, isOwn],
  );

  const update = useCallback(
    <K extends Exclude<keyof NewJobDraft, "phone">>(key: K, value: NewJobDraft[K]) => {
      edit((current) => ({ ...current, [key]: value }), [PATHS[key] ?? key]);
    },
    [edit],
  );
  const setCustomField = useCallback(
    (key: string, value: string | boolean) =>
      edit(
        (current) => ({ ...current, customFields: { ...current.customFields, [key]: value } }),
        [`customFields.${key}`],
      ),
    [edit],
  );
  /** Another job type: its fields and its length start again (design N.1). */
  const pickJobType = useCallback(
    (id: string | null) => {
      const type = hasSwitches ? jobTypes.data?.find((one) => one.id === id) : undefined;
      edit(
        (current) => withPickedType(withJobType(current, id), type),
        ["jobTypeId", "durationMinutes"],
      );
    },
    [edit, hasSwitches, jobTypes.data],
  );
  /** "Now": the picked time is dropped and never sent. */
  const pickNow = useCallback(() => edit(chooseNow, ["scheduledAt"]), [edit]);

  /** Nothing was sent: the problems show, also those in the closed part. */
  const refuse = useCallback(
    (problems: FieldErrors) => {
      setErrors(problems);
      setMorePressed((pressed) => moreAfterProblems(pressed, problems, isOwn));
      setBanner(t("newJob.check"));
    },
    [isOwn],
  );
  /** The job type of a draft that may be sent; null: its problems show. */
  const check = (current: NewJobDraft): JobType | null => {
    const problems = Object.entries(formProblems(current, jobType));
    if (problems.length === 0 && jobType) return jobType;
    refuse(Object.fromEntries(problems.map(([path, one]) => [path, t(`newJob.problem.${one}`)])));
    return null;
  };

  return {
    jobType,
    /** The problems so far, beside their fields. */
    showProblems: () => {
      if (draft) check(draft);
    },
    errors,
    setErrors,
    banner,
    setBanner,
    edit,
    update,
    setCustomField,
    pickJobType,
    pickNow,
    refuse,
    check,
    more: {
      isOpen: draft !== null && isMoreOpen(morePressed, draft, isOwn),
      setOpen: setMorePressed,
    },
  };
}
