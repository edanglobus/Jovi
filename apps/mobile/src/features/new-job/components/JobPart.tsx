// What is it? on New job's one page (B1033, design/v4/servlex-look/new-job-and-who-goes): five job types and More,
// and under them only what the picked one asks. Rules: shared's new-job-page.ts
import {
  type CarField,
  carWords,
  type FieldDefinition,
  jobTypesOnPage,
  questionParts,
} from "@jovi/shared";
import {
  ChoiceChips,
  CountField,
  FieldGroup,
  FieldRow,
  GroupCard,
  ListRow,
  SideField,
  space,
  useColors,
  ValueRow,
} from "@jovi/ui";
import { type ReactElement, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { CustomFieldInput } from "./CustomFieldInput";
import { TypesState } from "./JobTypeRow";
import { JobTypesSheet } from "./JobTypesSheet";

type Fields = Pick<
  NewJobForm,
  "jobTypes" | "jobType" | "errors" | "pickJobType" | "setCustomField"
>;
type Props = { form: Fields; draft: NewJobDraft };

export function JobPart({ form, draft }: Props) {
  const { jobTypes, jobType, errors } = form;
  const [isAll, setAll] = useState(false);
  const types = jobTypes.data ?? [];
  if (types.length === 0) return <TypesState form={form} />;
  const { shown, hasMore } = jobTypesOnPage(types, draft.jobTypeId);
  return (
    <View style={styles.part}>
      <ChoiceChips
        label={t("newJob.what")}
        choices={shown.map((type) => ({ value: type.id, label: type.name }))}
        picked={draft.jobTypeId}
        onPick={form.pickJobType}
        error={errors.jobTypeId}
        {...(hasMore && {
          more: { label: t("newJob.jobType.more"), onMore: () => setAll(true) },
        })}
      />
      {jobType ? (
        <Questions key={jobType.id} form={form} draft={draft} fields={jobType.fields} />
      ) : null}
      <JobTypesSheet
        open={isAll}
        types={types}
        picked={draft.jobTypeId}
        onPick={form.pickJobType}
        onClose={() => setAll(false)}
      />
    </View>
  );
}

function Questions({ form, draft, fields }: Props & { fields: readonly FieldDefinition[] }) {
  const [isCar, setCar] = useState(false);
  const { car, others } = questionParts(fields);
  // A pick from a list is pills of its own, under the rows.
  const rows = others.filter(({ type }) => type !== "select");
  const picks = others.filter(({ type }) => type === "select");
  const carError = car.map(({ field }) => form.errors[errorPath(field)]).find(Boolean);
  return (
    <>
      {car.length + rows.length > 0 ? (
        <FieldGroup>
          {car.length > 0 ? (
            <ValueRow
              key="car"
              icon="car"
              label={t("newJob.page.car")}
              value={carWords(car, draft.customFields)}
              add={t("newJob.page.add")}
              error={carError}
              onPress={() => setCar(true)}
            />
          ) : null}
          {rows.map((field) => questionRow({ form, draft, field }))}
        </FieldGroup>
      ) : null}
      {picks.map((field) => (
        <CustomFieldInput
          key={field.key}
          field={field}
          value={draft.customFields[field.key]}
          error={form.errors[errorPath(field)]}
          onChange={(value) => form.setCustomField(field.key, value)}
        />
      ))}
      <CarSheet form={form} draft={draft} car={car} isOpen={isCar} onClose={() => setCar(false)} />
    </>
  );
}

const errorPath = ({ key }: FieldDefinition) => `customFields.${key}`;

/** A row of the group, so it gets its line: no component around it. */
function questionRow({ form, draft, field }: Props & { field: FieldDefinition }): ReactElement {
  const { key, label, type } = field;
  const value = draft.customFields[key];
  const error = form.errors[errorPath(field)];
  const set = (next: string | boolean) => form.setCustomField(key, next);
  const text = typeof value === "string" ? value : "";
  if (type === "number") {
    const count = Number(text) || 0;
    return (
      <CountField
        key={key}
        label={label}
        value={text}
        placeholder="0"
        onChangeText={(typed) => set(typed.replace(/\D/g, ""))}
        less={{
          label: t("newJob.page.less", { label }),
          onPress: count > 1 ? () => set(String(count - 1)) : undefined,
        }}
        more={{ label: t("newJob.page.oneMore", { label }), onPress: () => set(String(count + 1)) }}
        error={error}
      />
    );
  }
  if (type === "boolean") {
    return <YesNo key={key} label={label} error={error} isOn={value === true} onChange={set} />;
  }
  return (
    <FieldRow
      key={key}
      icon="pencil"
      label={label}
      value={text}
      onChangeText={set}
      error={error}
      {...(!field.required && { add: t("newJob.page.add") })}
    />
  );
}

function YesNo({
  label,
  error,
  isOn,
  onChange,
}: {
  label: string;
  error: string | undefined;
  isOn: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useColors();
  return (
    <ListRow
      title={label}
      {...(error && { line: error })}
      end={
        <Switch
          accessibilityLabel={label}
          value={isOn}
          onValueChange={onChange}
          trackColor={{ true: colors.status.success, false: colors.border.strong }}
        />
      }
    />
  );
}

function CarSheet({
  form,
  draft,
  car,
  isOpen,
  onClose,
}: Props & { car: readonly CarField[]; isOpen: boolean; onClose: () => void }) {
  return (
    <BottomSheet
      title={t("newJob.page.car")}
      closeLabel={t("newJob.page.close")}
      isOpen={isOpen}
      onClose={onClose}
    >
      <GroupCard>
        {car.map(({ part, field }, index) => {
          const value = draft.customFields[field.key];
          return (
            <SideField
              key={field.key}
              label={t(`newJob.page.car.${part}`)}
              placeholder={t("newJob.page.add")}
              value={typeof value === "string" ? value : ""}
              onChangeText={(text) => form.setCustomField(field.key, text)}
              error={form.errors[errorPath(field)]}
              autoFocus={index === 0}
              autoCapitalize="words"
              autoCorrect={false}
              keyboardType={field.type === "number" ? "number-pad" : "default"}
            />
          );
        })}
      </GroupCard>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ part: { gap: space.sm } });
