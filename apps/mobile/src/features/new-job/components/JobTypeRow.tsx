// Job type as chips: the first few, More for the rest, then the picked type's questions and the job's description.
import { shownJobTypes } from "@jovi/shared";
import { Button, ChoiceChips, FormNote, Input } from "@jovi/ui";
import { useState } from "react";
import { type TextKey, t } from "../../../i18n";
import { isOffline } from "../../auth";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFields } from "./CustomFields";

/** In place of the job types while there are none to press; null: there are. */
export function TypesState({
  form,
  emptyLine = "newJob.typesEmpty",
}: {
  form: Pick<Fields, "jobTypes" | "errors">;
  emptyLine?: TextKey;
}) {
  const { jobTypes, errors } = form;
  const line = stateLine(form, emptyLine);
  if (!line) return null;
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

type Fields = Pick<
  NewJobForm,
  "jobTypes" | "jobType" | "errors" | "pickJobType" | "setCustomField" | "update"
>;

/** The line in place of the chips while there are none; null: there are. */
function stateLine({ jobTypes }: Pick<Fields, "jobTypes">, emptyLine: TextKey): TextKey | null {
  if (jobTypes.isPending) return "newJob.typesLoading";
  if (jobTypes.isError)
    return isOffline(jobTypes.error) ? "newJob.typesOffline" : "newJob.typesFailed";
  return jobTypes.data.length === 0 ? emptyLine : null;
}

export function JobTypeRow({
  form,
  draft,
  emptyLine = "newJob.typesEmpty",
  label = "newJob.jobType",
  onMore,
}: {
  form: Fields;
  draft: NewJobDraft;
  /** New job: More opens the list of them all, the picked one can be pressed off, and the note has its own card. */
  onMore?: () => void;
  /** Said when the business has no job types. */
  emptyLine?: TextKey;
  label?: TextKey;
}) {
  const { jobTypes, jobType, errors } = form;
  const [showAll, setShowAll] = useState(false);
  if (stateLine(form, emptyLine)) {
    return (
      <>
        <TypesState form={form} emptyLine={emptyLine} />
        {onMore ? null : <Description form={form} draft={draft} />}
      </>
    );
  }
  const types = jobTypes.data ?? [];
  const shown = shownJobTypes(types, draft.jobTypeId, showAll);
  return (
    <>
      <ChoiceChips
        label={t(label)}
        choices={shown.map((type) => ({ value: type.id, label: type.name }))}
        picked={draft.jobTypeId}
        onPick={(id) => (id || onMore) && form.pickJobType(id)}
        oneLine={onMore !== undefined}
        error={errors.jobTypeId}
        more={
          shown.length < types.length
            ? { label: t("newJob.jobType.more"), onMore: onMore ?? (() => setShowAll(true)) }
            : undefined
        }
      />
      <CustomFields form={form} draft={draft} fields={jobType?.fields ?? []} />
      {onMore ? null : <Description form={form} draft={draft} />}
    </>
  );
}

/** Add a job's: on every job, whatever its type asks. */
function Description({
  form,
  draft,
}: {
  form: Pick<Fields, "errors" | "update">;
  draft: NewJobDraft;
}) {
  return (
    <Input
      isCard
      label={t("newJob.notes")}
      placeholder={t("newJob.notes.placeholder")}
      value={draft.notes}
      onChangeText={(value) => form.update("notes", value)}
      error={form.errors.notes}
      multiline
    />
  );
}

const START = { alignSelf: "flex-start" } as const;
