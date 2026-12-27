// Edit job in the job's panel (B273, B470, design jobs-edit-job-drawer 222:11608): Job card with Job
// type, Date, Start time and Length, then address, price, notes, Urgent and lead source (B628), the push line, Cancel and Save changes, and Tech busy.
// What shows and what is sent: ../edit.ts and ../hooks/use-edit-job.ts.
import { businessClock, leadSources } from "@jovi/shared";
import { Button, Checkbox, ChoiceChips, Input, Textarea } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Card, FieldInputs, inputStyle, LengthChips, labelText, Problem } from "../../new-job";
import { AddressField, Banner, DayField, PanelCheck, TimeField } from "../../ui";
import {
  type EditOption,
  jobLine,
  jobTypeOptions,
  movedTime,
  pushLine,
  shownLength,
  shownTime,
} from "../edit";
import type { EditJobView } from "../hooks/use-edit-job";

function Select({
  name,
  label,
  value,
  options,
  error,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  options: readonly EditOption[];
  error?: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div
      data-field={name}
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
    >
      <label style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
        <span style={labelText}>{label}</span>
        <select
          name={name}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange(event.target.value)}
          style={inputStyle(Boolean(error))}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <Problem path={name} message={error} />
    </div>
  );
}

/** The job type's problem, or one of a field this list of types doesn't have (an older read). */
const jobTypeProblem = ({ problems, fields }: EditJobView): string | undefined =>
  problems.jobType ??
  Object.entries(problems).find(
    ([path]) =>
      path.startsWith("customFields.") && !fields.some(({ key }) => path === `customFields.${key}`),
  )?.[1];

/** What the job type doesn't change: where, for how much, and what the tech should know. */
function Extras({ edit, businessId }: { edit: EditJobView; businessId: string }) {
  const { draft, problems } = edit;
  if (!draft) return null;
  const { address, placeId, notes, price, tax, urgent, leadSource } = draft.extras;
  return (
    <>
      {address === null ? null : (
        <AddressField
          name="address"
          label={t("newJob.address")}
          businessId={businessId}
          value={address}
          isKnown={placeId !== null}
          onType={(typed) => edit.onExtras({ address: typed, placeId: null }, "address")}
          onPick={(pick) => edit.onExtras({ address: pick.text, placeId: pick.placeId }, "address")}
          error={problems.address}
          errorPath="address"
        />
      )}
      <Input
        name="price"
        inputMode="decimal"
        autoComplete="off"
        label={t("newJob.price")}
        value={price}
        onChange={(event) => edit.onExtras({ price: event.target.value }, "quotedPriceCents")}
        error={problems.quotedPriceCents}
        errorPath="quotedPriceCents"
      />
      <Input
        name="tax"
        inputMode="decimal"
        autoComplete="off"
        label={t("priced.tax")}
        hint={t("newJob.tax.hint")}
        value={tax}
        onChange={(event) => edit.onExtras({ tax: event.target.value }, "taxBasisPoints")}
        error={problems.taxBasisPoints}
        errorPath="taxBasisPoints"
      />
      {notes === null ? null : (
        <Textarea
          name="notes"
          label={t("jobs.edit.notes")}
          placeholder={t("jobs.edit.notes.placeholder")}
          value={notes}
          onChange={(event) => edit.onExtras({ notes: event.target.value }, "notes")}
          error={problems.notes}
          errorPath="notes"
        />
      )}
      <Checkbox
        name="urgent"
        label={t("newJob.urgent")}
        hint={t("newJob.urgent.hint")}
        checked={urgent}
        onCheckedChange={(checked) => edit.onExtras({ urgent: checked })}
      />
      <div data-field="leadSource">
        <ChoiceChips
          label={t("newJob.leadSource")}
          choices={leadSources.map((value) => ({ value, label: t(`jobs.detail.source.${value}`) }))}
          picked={leadSource}
          onPick={(source) => edit.onExtras({ leadSource: source })}
        />
      </div>
    </>
  );
}

/** The panel's body in Edit job; the draft is the hook's, so it stays while the panel redraws. */
export function EditJobForm({
  edit,
  timeZone,
  userId,
}: {
  edit: EditJobView;
  timeZone: string;
  userId: string | null;
}) {
  const { job, draft } = edit;
  if (!job || !draft) return null;
  const shown = shownTime(draft, job);
  const clock = businessClock(new Date(shown), timeZone);
  const push = pushLine(job, userId);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      {edit.banner ? <Banner type="warning" title={edit.banner} body="" /> : null}
      <Card title={t("jobs.edit.job")} line={jobLine(job)}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
          <Select
            name="jobTypeId"
            label={t("jobs.edit.jobType")}
            value={draft.jobTypeId}
            options={jobTypeOptions(job, edit.jobTypes)}
            error={jobTypeProblem(edit)}
            onChange={edit.onJobType}
          />
          <FieldInputs
            fields={edit.fields}
            values={draft.customFields}
            errors={edit.problems}
            onChange={edit.onField}
          />
          <DayField
            name="date"
            label={t("jobs.edit.date")}
            timeZone={timeZone}
            day={clock.day}
            onPick={(day) => edit.onStart(movedTime(shown, timeZone, { day }))}
          />
          <TimeField
            name="startTime"
            label={t("jobs.edit.startTime")}
            timeZone={timeZone}
            day={clock.day}
            minute={clock.minute}
            error={edit.problems.startTime}
            onPick={(minute) => edit.onStart(movedTime(shown, timeZone, { minute }))}
          />
          <LengthChips
            key={draft.jobTypeId}
            minutes={shownLength(draft, job, edit.jobTypes)}
            error={edit.problems.length}
            onChange={(minutes) => {
              if (minutes !== null) edit.onLength(minutes);
            }}
          />
          <Extras edit={edit} businessId={job.businessId} />
        </div>
      </Card>
      {push ? <Banner type="info" title={push} body="" /> : null}
    </div>
  );
}

export function EditJobFooter({ edit, timeZone }: { edit: EditJobView; timeZone: string }) {
  return (
    <>
      <Button variant="secondary" size="sm" onClick={edit.onCancel}>
        {t("jobs.edit.cancel")}
      </Button>
      <Button
        size="sm"
        onClick={() => edit.onSave(timeZone)}
        loading={edit.sending}
        loadingLabel={t("working.saving")}
      >
        {t("jobs.edit.save")}
      </Button>
    </>
  );
}

/** The calendar's Tech busy words after the save answered 409, with Change time and Save anyway. */
export function EditBusyCheck({ edit, timeZone }: { edit: EditJobView; timeZone: string }) {
  const { busy } = edit;
  if (!busy) return null;
  return (
    <PanelCheck
      icon="warning"
      title={busy.title}
      description={busy.words}
      main="stay"
      stay={{ label: t("jobs.edit.changeTime"), onPress: edit.onChangeTime }}
      go={{
        label: t("jobs.edit.saveAnyway"),
        onPress: () => edit.onSaveAnyway(timeZone),
        disabled: edit.sending,
      }}
    />
  );
}
