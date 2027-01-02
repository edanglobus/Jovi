// What is it? on New job's one page (B1034): five job types and More, and under them only what the picked one asks.
// Rules: shared's new-job-page.ts
import {
  type CarField,
  carWords,
  type FieldDefinition,
  jobTypesOnPage,
  questionParts,
} from "@jovi/shared";
import {
  ChoiceChips,
  CountRow,
  DrawerField,
  FieldGroup,
  FloatPanel,
  IconField,
  Input,
  OpenRow,
  SideGroup,
  SwitchRow,
} from "@jovi/ui/web";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { typesLine } from "./JobTypeField";

type Props = { form: NewJobForm };

export function JobPart({ form }: Props) {
  const { draft, errors, jobType, jobTypes } = form;
  const [isAll, setAll] = useState(false);
  const chips = useRef<HTMLDivElement>(null);
  const line = typesLine(form);
  if (line !== null) {
    return (
      <div data-field="jobTypeId">
        <DrawerField label={t("newJob.what")} error={errors.jobTypeId} errorPath="jobTypeId">
          {line}
        </DrawerField>
      </div>
    );
  }
  const types = jobTypes.data ?? [];
  const { shown, hasMore } = jobTypesOnPage(types, draft.jobTypeId);
  const choicesOf = (some: typeof types) =>
    some.map(({ id, name }) => ({ value: id, label: name }));
  return (
    <div style={{ display: "grid", gap: "var(--space-md)" }}>
      <div data-field="jobTypeId" ref={chips}>
        <ChoiceChips
          isTitle
          label={t("newJob.what")}
          choices={choicesOf([...shown])}
          picked={draft.jobTypeId}
          onPick={form.setJobType}
          error={errors.jobTypeId}
          errorPath="jobTypeId"
          more={
            hasMore
              ? { label: t("newJob.jobType.more"), onMore: () => setAll((open) => !open) }
              : undefined
          }
        />
      </div>
      <FloatPanel
        label={t("newJob.jobType")}
        isOpen={isAll}
        onClose={() => setAll(false)}
        anchor={chips}
      >
        <ChoiceChips
          label={t("newJob.jobType")}
          hideLabel
          choices={choicesOf(types)}
          picked={draft.jobTypeId}
          onPick={(id) => {
            form.setJobType(id);
            setAll(false);
          }}
        />
      </FloatPanel>
      {jobType ? <Questions key={jobType.id} form={form} fields={jobType.fields} /> : null}
    </div>
  );
}

const pathOf = ({ key }: FieldDefinition) => `customFields.${key}`;

function Questions({ form, fields }: Props & { fields: readonly FieldDefinition[] }) {
  const { car, others } = questionParts(fields);
  // A pick from a list is pills of its own, under the rows.
  const rows = others.filter(({ type }) => type !== "select");
  const picks = others.filter(({ type }) => type === "select");
  const { customFields } = form.draft;
  return (
    <>
      {car.length + rows.length > 0 ? (
        <FieldGroup>
          {car.length > 0 ? <CarRow key="car" form={form} car={car} /> : null}
          {rows.map((field) => (
            <Question key={field.key} form={form} field={field} />
          ))}
        </FieldGroup>
      ) : null}
      {picks.map((field) => {
        const value = customFields[field.key];
        return (
          <ChoiceChips
            key={field.key}
            label={field.required ? field.label : t("newJob.optionalField", { label: field.label })}
            choices={(field.options ?? []).map((option) => ({ value: option, label: option }))}
            picked={typeof value === "string" && value !== "" ? value : null}
            onPick={(picked) => form.setCustomField(field.key, picked ?? "")}
            error={form.errors[pathOf(field)]}
            errorPath={pathOf(field)}
          />
        );
      })}
    </>
  );
}

function Question({ form, field }: Props & { field: FieldDefinition }) {
  const { key, label, type, required } = field;
  const name = pathOf(field);
  const value = form.draft.customFields[key];
  const text = typeof value === "string" ? value : "";
  const set = (next: string | boolean) => form.setCustomField(key, next);
  const common = { label, name, error: form.errors[name], errorPath: name };
  if (type === "number") {
    return (
      <CountRow
        {...common}
        value={text}
        onValueChange={set}
        lessLabel={t("newJob.page.less", { label })}
        moreLabel={t("newJob.page.oneMore", { label })}
      />
    );
  }
  if (type === "boolean") {
    return <SwitchRow {...common} checked={value === true} onCheckedChange={set} />;
  }
  return (
    <IconField icon="pencil" {...(!required && { add: t("newJob.page.add") })}>
      <Input
        {...common}
        autoComplete="off"
        placeholder={label}
        value={text}
        onChange={(event) => set(event.target.value)}
      />
    </IconField>
  );
}

/** Make, model and year in one row. */
function CarRow({ form, car }: Props & { car: readonly CarField[] }) {
  const { draft, errors, jobType } = form;
  return (
    <OpenRow
      icon="car"
      label={t("newJob.page.car")}
      title={jobType?.name}
      value={carWords(car, draft.customFields)}
      add={t("newJob.page.add")}
      error={car.map(({ field }) => errors[pathOf(field)]).find(Boolean)}
      errorPath="car"
    >
      {() => (
        <SideGroup>
          {car.map(({ part, field }) => {
            const value = draft.customFields[field.key];
            return (
              <Input
                key={field.key}
                name={pathOf(field)}
                autoComplete="off"
                label={t(`newJob.page.car.${part}`)}
                placeholder={t("newJob.page.add")}
                inputMode={field.type === "number" ? "numeric" : "text"}
                value={typeof value === "string" ? value : ""}
                onChange={(event) => form.setCustomField(field.key, event.target.value)}
                error={errors[pathOf(field)]}
                errorPath={pathOf(field)}
              />
            );
          })}
        </SideGroup>
      )}
    </OpenRow>
  );
}
