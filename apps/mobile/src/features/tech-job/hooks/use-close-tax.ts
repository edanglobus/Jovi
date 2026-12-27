// The Tax field of Close the job (B720): what it starts with, until something is typed.
// Spec: agent-os/specs/2026-12-26-0900-tax-on-top
import { taxRateText } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { savedRateOptions } from "../../priced";
import { type CloseForm, taxInvalid } from "../close-form";

export interface CloseTax {
  value: string;
  hint: string;
  error: string | undefined;
  /** The saved rate could not be read: the person has to look at it. */
  isUnread: boolean;
  /** Still on its way: closing waits for it. */
  isReading: boolean;
}

export function useCloseTax(input: {
  businessId: string;
  userId: string | null;
  /** The job's own rate; null: it has none; undefined: not known, or a canceled job. */
  jobRate: number | null | undefined;
  isJobReading: boolean;
  form: CloseForm;
}) {
  const { businessId, userId, jobRate, isJobReading, form } = input;
  const needsSaved = userId !== null && jobRate === null;
  const saved = useQuery({
    ...savedRateOptions(api.call, { userId: userId ?? "", businessId }),
    enabled: needsSaved,
  });
  const isUntyped = needsSaved && form.taxText === null && saved.data === undefined;
  // A slow read must not close a job without its tax; after one failed try, or offline, they type it.
  const isSavedReading = isUntyped && saved.isFetching && saved.failureCount === 0;
  const waits = isSavedReading || (isJobReading && form.taxText === null);
  const filled: CloseForm = {
    ...form,
    taxText: form.taxText ?? taxRateText(jobRate ?? saved.data),
  };
  const isUnread = !waits && form.taxText === null && (isUntyped || jobRate === undefined);
  const tax: CloseTax = {
    value: filled.taxText ?? "",
    hint: t(isUnread ? "close.taxUnread" : "newJob.tax.hint"),
    error: taxInvalid(filled) ? t("newJob.problem.taxInvalid") : undefined,
    isUnread,
    isReading: waits,
  };
  return { filled, tax, waits };
}
