// Job type as chips: the first few, More for the rest, then the picked type's required fields.
import { requiredFields, shownJobTypes } from "@jovi/shared";
import { Button, ChoiceChips, FormNote } from "@jovi/ui";
import { useState } from "react";
import { type TextKey, t } from "../../../i18n";
import { isOffline } from "../../auth";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFields } from "./CustomFields";

/** The line in place of the chips while there are none; null: there are. */
function stateLine({ jobTypes }: NewJobForm): TextKey | null {
  if (jobTypes.isPending) return "newJob.typesLoading";
  if (jobTypes.isError)
    return isOffline(jobTypes.error) ? "newJob.typesOffline" : "newJob.typesFailed";
  return jobTypes.data.length === 0 ? "newJob.typesEmpty" : null;
}

export function JobTypeRow({ form, draft }: { form: NewJobForm; draft: NewJobDraft }) {
  const { jobTypes, jobType, errors } = form;
  const [showAll, setShowAll] = useState(false);
  const line = stateLine(form);
  if (line) {
    return (
      <>
        <FormNote tone={jobTypes.isError ? "error" : "neutral"}>{t(line)}</FormNote>
        {jobTypes.isError ? (
          <Button
            variant="secondary"
            size="sm"
            style={START}
            loading={jobTypes.isFetching}
            onPress={() => void jobTypes.refetch()}
          >
            {t("newJob.retry")}
          </Button>
        ) : null}
        {errors.jobTypeId ? <FormNote tone="error">{errors.jobTypeId}</FormNote> : null}
      </>
    );
  }
  const types = jobTypes.data ?? [];
  const shown = shownJobTypes(types, draft.jobTypeId, showAll);
  return (
    <>
      <ChoiceChips
        label={t("newJob.jobType")}
        choices={shown.map((type) => ({ value: type.id, label: type.name }))}
        picked={draft.jobTypeId}
        // A job needs a type, so pressing the picked one keeps it.
        onPick={(id) => id && form.pickJobType(id)}
        error={errors.jobTypeId}
        more={
          shown.length < types.length
            ? { label: t("newJob.jobType.more"), onMore: () => setShowAll(true) }
            : undefined
        }
      />
      <CustomFields form={form} draft={draft} fields={requiredFields(jobType)} />
    </>
  );
}

const START = { alignSelf: "flex-start" } as const;
