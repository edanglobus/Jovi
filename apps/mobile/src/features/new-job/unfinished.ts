// The words of a job not finished (B858), on Today.
import { missingPart } from "@jovi/shared";
import { t } from "../../i18n";
import { formProblems, type NewJobDraft } from "./form";

/** Their name, or whatever else is typed. */
export function unfinishedTitle(draft: NewJobDraft): string {
  const { customerName, street, phone } = draft;
  return customerName.trim() || street.trim() || phone.trim() || t("newJob.title");
}

/** "Still needs an address"; the job types are not read here, so a picked one is taken as fine. */
export function unfinishedLine(draft: NewJobDraft, now: Date): string {
  const problems = formProblems(draft, undefined, now);
  if (draft.jobTypeId !== null) delete problems.jobTypeId;
  return t(`newJob.unfinished.${missingPart(problems, false) ?? "ready"}`);
}
