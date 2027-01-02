// What New job's one page says on the web (B1034): the rows and the main button. The phone has the same in
// apps/mobile/src/features/new-job/page.ts; the rules both share are in @jovi/shared's new-job-page.ts.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import {
  isOddPhone,
  type JobType,
  type LeadSource,
  type MissingPart,
  missingDigits,
  saidLength,
} from "@jovi/shared";
import { t } from "../../i18n";
import { chipText, type FieldErrors, lookupPhone, type NewJobDraft } from "./form";

/** "2 digits missing", or that it is no US number; undefined: it is one, or nothing is typed. */
export function phoneTrouble(phone: string): string | undefined {
  if (phone.trim() === "" || lookupPhone(phone) !== null) return undefined;
  const count = missingDigits(phone);
  if (count !== null) return t("newJob.page.phoneMissing", { count });
  return isOddPhone(phone) ? t("newJob.phone.odd") : t("newJob.page.phoneCheck");
}

/** "Came back" is said of a person; the saved word is a report's. */
export const sourceLabel = (source: LeadSource): string =>
  source === "repeat" ? t("newJob.page.fromRepeat") : t(`jobs.detail.source.${source}`);

/** The row Note and more: all that is filled in behind it. Tax only when it is not the business's own. */
export function moreWords(draft: NewJobDraft, jobType: JobType | undefined): string {
  const { notes, urgent, aptNote, email, tax, durationMinutes } = draft;
  const said =
    jobType && durationMinutes !== null
      ? saidLength(durationMinutes, jobType.durationMinutes)
      : null;
  const taxWords = (rate: string) =>
    rate === "" ? t("priced.noTax") : t("newJob.page.taxOf", { tax: rate.replace(/%$/, "") });
  return [
    notes.trim(),
    urgent ? t("newJob.urgent") : "",
    aptNote.trim(),
    email.trim(),
    tax === null ? "" : taxWords(tax.trim()),
    said === null ? "" : chipText(said),
  ]
    .filter(Boolean)
    .join(", ");
}

const MORE_PATHS = ["notes", "customerEmail", "taxBasisPoints", "durationMinutes", "urgent"];

/** A problem behind the row Note and more. */
export const hasMoreTrouble = (errors: FieldErrors): boolean =>
  MORE_PATHS.some((path) => errors[path] !== undefined);

/** "Next: phone", or "Fix the phone" when it is typed and is not one. */
export const nextWords = (part: MissingPart, draft: NewJobDraft): string =>
  part === "phone" && draft.phone.trim() !== ""
    ? t("newJob.page.fixPhone")
    : t(`newJob.first.${part}`);
