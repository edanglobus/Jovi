// Job type as chips: the first few, More for the rest, then the picked type's required fields.
import type { JobType } from "@jovi/shared";
import { Button, ChoiceChips, DrawerField, DrawerNote } from "@jovi/ui/web";
import { type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFields } from "./CustomFields";

/** Shown before More, in the API's order. */
const FIRST_TYPES = 4;

/** The types on show; the picked one always is. One more than the first few needs no More. */
function shownTypes(types: JobType[], picked: string | null, showAll: boolean): JobType[] {
  if (showAll || types.length <= FIRST_TYPES + 1) return types;
  return types.filter((type, index) => index < FIRST_TYPES || type.id === picked);
}

/** The line in place of the chips, while there are none. */
function stateLine({ jobTypes }: NewJobForm): ReactElement | null {
  if (jobTypes.isPending) return <DrawerNote role="status">{t("newJob.typesLoading")}</DrawerNote>;
  if (jobTypes.isError) {
    return (
      <DrawerNote
        role="alert"
        action={
          <Button size="sm" variant="secondary" onClick={() => void jobTypes.refetch()}>
            {t("newJob.retry")}
          </Button>
        }
      >
        {t("newJob.typesFailed")}
      </DrawerNote>
    );
  }
  return jobTypes.data.length === 0 ? <DrawerNote>{t("newJob.typesEmpty")}</DrawerNote> : null;
}

export function JobTypeField({ form }: { form: NewJobForm }) {
  const { draft, errors, jobTypes } = form;
  const [showAll, setShowAll] = useState(false);
  const types = jobTypes.data ?? [];
  const shown = shownTypes(types, draft.jobTypeId, showAll);
  const line = stateLine(form);
  return (
    <>
      <div data-field="jobTypeId">
        {line !== null ? (
          <DrawerField label={t("newJob.jobType")} error={errors.jobTypeId} errorPath="jobTypeId">
            {line}
          </DrawerField>
        ) : (
          <ChoiceChips
            label={t("newJob.jobType")}
            choices={shown.map((type) => ({ value: type.id, label: type.name }))}
            picked={draft.jobTypeId}
            // A job needs a type, so pressing the picked one keeps it.
            onPick={(id) => id && form.setJobType(id)}
            error={errors.jobTypeId}
            errorPath="jobTypeId"
            more={
              shown.length < types.length
                ? { label: t("newJob.jobType.more"), onMore: () => setShowAll(true) }
                : undefined
            }
          />
        )}
      </div>
      <CustomFields form={form} required />
    </>
  );
}
