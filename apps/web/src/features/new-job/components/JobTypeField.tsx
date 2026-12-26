// Job type as chips: the first few, More for the rest, then the picked type's questions and the job's description.
import { shownJobTypes } from "@jovi/shared";
import { Button, ChoiceChips, DrawerField, DrawerNote, Textarea } from "@jovi/ui/web";
import { type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { FieldInputs } from "./CustomFields";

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
  const { draft, errors, jobType, jobTypes } = form;
  const [showAll, setShowAll] = useState(false);
  const types = jobTypes.data ?? [];
  const shown = shownJobTypes(types, draft.jobTypeId, showAll);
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
      <FieldInputs
        fields={jobType?.fields ?? []}
        values={draft.customFields}
        errors={errors}
        onChange={form.setCustomField}
      />
      <div data-field="notes">
        <Textarea
          name="notes"
          label={t("newJob.notes")}
          placeholder={t("newJob.notes.placeholder")}
          value={draft.notes}
          onChange={(event) => form.setField("notes", event.target.value)}
          error={errors.notes}
          errorPath="notes"
        />
      </div>
    </>
  );
}
