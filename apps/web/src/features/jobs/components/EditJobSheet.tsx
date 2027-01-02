// Edit job in the new look (B959, picture 50): the questions of New job in white fields, day, start and length in one
// row. What is sent and every rule are today's (`useEditJob`); only what is drawn is new.
import { businessClock, leadSources, shownJobTypes } from "@jovi/shared";
import {
  Checkbox,
  ChoiceChips,
  DrawerField,
  DrawerFields,
  FieldCard,
  Input,
  Textarea,
} from "@jovi/ui/web";
import { type ReactNode, useState } from "react";
import { t } from "../../../i18n";
import { LengthField, QuestionRows } from "../../new-job";
import { AddressField, Banner, DayField, TimeField } from "../../ui";
import { jobTypeOptions, jobTypeProblem, movedTime, shownLength, shownTime } from "../edit";
import type { EditJobView } from "../hooks/use-edit-job";

/** As many in a row as fit, one over the other in a phone's window. */
const row = (least: number) =>
  ({
    display: "grid",
    gridTemplateColumns: `repeat(auto-fit, minmax(${least}px, 1fr))`,
    gap: "var(--space-sm)",
    alignItems: "start",
  }) as const;

const One = ({ field, children }: { field: string; children: ReactNode }) => (
  <FieldCard>
    <div data-field={field}>{children}</div>
  </FieldCard>
);

function WhatIsIt({ edit }: { edit: EditJobView }) {
  const [showAll, setShowAll] = useState(false);
  const { job, draft } = edit;
  if (!job || !draft) return null;
  const types = jobTypeOptions(job, edit.jobTypes).map(({ value, label }) => ({
    id: value,
    label,
  }));
  const shown = shownJobTypes(types, draft.jobTypeId, showAll);
  return (
    <>
      <div data-field="jobTypeId">
        <ChoiceChips
          label={t("newJob.what")}
          choices={shown.map(({ id, label }) => ({ value: id, label }))}
          picked={draft.jobTypeId}
          // A job always has a type: a second press keeps it.
          onPick={(id) => id !== null && edit.onJobType(id)}
          error={jobTypeProblem(edit.problems, edit.fields)}
          errorPath="jobTypeId"
          more={
            shown.length < types.length
              ? { label: t("newJob.jobType.more"), onMore: () => setShowAll(true) }
              : undefined
          }
        />
      </div>
      {edit.fields.length > 0 ? (
        <FieldCard>
          <QuestionRows
            fields={edit.fields}
            values={draft.customFields}
            errors={edit.problems}
            onChange={edit.onField}
          />
        </FieldCard>
      ) : null}
    </>
  );
}

function When({ edit, timeZone }: { edit: EditJobView; timeZone: string }) {
  const { job, draft, problems } = edit;
  if (!job || !draft) return null;
  const shown = shownTime(draft, job);
  const { day, minute } = businessClock(new Date(shown), timeZone);
  return (
    <DrawerField label={t("newJob.when.ask")}>
      <div style={row(140)}>
        <One field="date">
          <DayField
            name="date"
            label={t("newJob.when.day")}
            timeZone={timeZone}
            day={day}
            onPick={(next) => edit.onStart(movedTime(shown, timeZone, { day: next }))}
          />
        </One>
        <One field="startTime">
          <TimeField
            name="startTime"
            label={t("jobs.edit.starts")}
            timeZone={timeZone}
            day={day}
            minute={minute}
            error={problems.startTime}
            onPick={(next) => edit.onStart(movedTime(shown, timeZone, { minute: next }))}
          />
        </One>
        <FieldCard>
          {/* Another job type starts again from its own length. */}
          <LengthField
            key={draft.jobTypeId}
            label={t("jobs.edit.takes")}
            minutes={shownLength(draft, job, edit.jobTypes)}
            error={problems.length}
            onChange={edit.onLength}
          />
        </FieldCard>
      </div>
    </DrawerField>
  );
}

/** Left out for who may not see the customer. */
function Where({ edit }: { edit: EditJobView }) {
  const { job, draft, problems } = edit;
  if (!job || !draft || draft.extras.address === null) return null;
  const { address, placeId } = draft.extras;
  return (
    <DrawerField label={t("jobs.edit.where")}>
      <One field="address">
        <AddressField
          name="address"
          label={t("newJob.address")}
          businessId={job.businessId}
          value={address}
          isKnown={placeId !== null}
          onType={(typed) => edit.onExtras({ address: typed, placeId: null }, "address")}
          onPick={(pick) => edit.onExtras({ address: pick.text, placeId: pick.placeId }, "address")}
          error={problems.address}
          errorPath="address"
        />
      </One>
    </DrawerField>
  );
}

function Price({ edit }: { edit: EditJobView }) {
  const { draft, problems } = edit;
  if (!draft) return null;
  const { price, tax } = draft.extras;
  return (
    <DrawerField label={t("jobs.edit.priceTold")}>
      <div style={row(160)}>
        <One field="quotedPriceCents">
          <Input
            name="price"
            inputMode="decimal"
            autoComplete="off"
            label={t("jobs.edit.price")}
            placeholder={t("jobs.edit.noPrice")}
            value={price}
            onChange={({ target }) => edit.onExtras({ price: target.value }, "quotedPriceCents")}
            error={problems.quotedPriceCents}
            errorPath="quotedPriceCents"
          />
        </One>
        <One field="taxBasisPoints">
          <Input
            name="tax"
            inputMode="decimal"
            autoComplete="off"
            label={t("jobs.edit.tax")}
            placeholder={t("priced.noTax")}
            value={tax}
            onChange={({ target }) => edit.onExtras({ tax: target.value }, "taxBasisPoints")}
            error={problems.taxBasisPoints}
            errorPath="taxBasisPoints"
          />
        </One>
      </div>
    </DrawerField>
  );
}

function Rest({ edit }: { edit: EditJobView }) {
  const { draft, problems } = edit;
  if (!draft) return null;
  const { notes, urgent, leadSource } = draft.extras;
  return (
    <>
      {notes === null ? null : (
        <One field="notes">
          <Textarea
            name="notes"
            label={t("jobs.edit.beforeYouGoIn")}
            placeholder={t("jobs.edit.notes.placeholder")}
            value={notes}
            onChange={({ target }) => edit.onExtras({ notes: target.value }, "notes")}
            error={problems.notes}
            errorPath="notes"
          />
        </One>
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

export function EditJobSheet({ edit, timeZone }: { edit: EditJobView; timeZone: string }) {
  return (
    <DrawerFields>
      {edit.banner ? <Banner type="warning" title={edit.banner} body="" /> : null}
      <WhatIsIt edit={edit} />
      <When edit={edit} timeZone={timeZone} />
      <Where edit={edit} />
      <Price edit={edit} />
      <Rest edit={edit} />
    </DrawerFields>
  );
}
