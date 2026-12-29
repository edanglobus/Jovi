// New job's parts in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): who it is for first, and the
// rest once that is said. The rules are ../components/NewJobForm.tsx's own; only what is drawn is new.
import { GroupCard, InputRow, space } from "@jovi/ui";
import type { ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import { t } from "../../../i18n";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhoView } from "../who";
import type { CustomerFields } from "./CustomerRows";
import { JobTypeRow } from "./JobTypeRow";
import { MorePart } from "./MorePart";
import { isPickingAddress } from "./NewCustomer";
import { PriceToSay } from "./PriceToSay";
import { WhenPills } from "./WhenPills";
import { WhoCard } from "./WhoCard";
import { WhoIsIt, type WhoPart } from "./WhoIsIt";

type Fields = Pick<NewJobForm, "errors" | "update">;

/** The note for the tech, by what it is for. */
export function BeforeYouGoIn({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  return (
    <GroupCard>
      <InputRow
        icon="message"
        label={t("newJob.beforeYouGoIn")}
        placeholder={t("newJob.note.placeholder")}
        value={draft.notes}
        onChangeText={(value) => form.update("notes", value)}
        error={form.errors.notes}
        multiline
      />
    </GroupCard>
  );
}

export function NewLookParts({
  form,
  draft,
  view,
  who,
  fields,
  mark,
  warning,
  onAllTypes,
  onAllTechs,
}: {
  form: NewJobForm;
  draft: NewJobDraft;
  view: WhoView;
  /** Which part of "Who is it for?" shows. */
  who: WhoPart;
  fields: CustomerFields;
  /** For the main button, which goes to these parts by moving the page. */
  mark: (place: "jobType" | "who") => ViewProps;
  /** They have an open job already. */
  warning: ReactNode;
  onAllTypes: () => void;
  onAllTechs: () => void;
}) {
  const isRestShown = who.part !== "find" && !isPickingAddress(form);
  return (
    <>
      <WhoIsIt form={form} draft={draft} fields={fields} who={who} />
      {warning}
      {isRestShown ? (
        <>
          <View {...mark("jobType")} style={PARTS}>
            <JobTypeRow form={form} draft={draft} label="newJob.what" onMore={onAllTypes} />
          </View>
          <WhenPills form={form} draft={draft} />
          <PriceToSay form={form} draft={draft} />
          <View {...mark("who")}>
            <WhoCard form={form} view={view} title="newJob.whoGoes" onAllTechs={onAllTechs} />
          </View>
          <BeforeYouGoIn form={form} draft={draft} />
          <MorePart form={form} draft={draft} savedRate={form.savedRate} />
        </>
      ) : null}
    </>
  );
}

const PARTS = { gap: space.lg } as const;
