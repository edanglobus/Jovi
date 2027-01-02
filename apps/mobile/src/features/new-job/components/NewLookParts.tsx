// New job's parts in the new look (B1000, design/v4/servlex-look, picture 69): the whole job on one page, and
// nothing moves while it is filled in. The rules are ../components/NewJobForm.tsx's own; only what is drawn is new.
import { space } from "@jovi/ui";
import type { ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import type { NewJobDraft } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhoView } from "../who";
import type { CustomerFields } from "./CustomerRows";
import { Extras } from "./Extras";
import { JobTypeRow } from "./JobTypeRow";
import { WhenPills } from "./WhenPills";
import { WhoGoes } from "./WhoGoes";
import { WhoIsIt, type WhoPart } from "./WhoIsIt";

export function NewLookParts({
  form,
  draft,
  view,
  who,
  fields,
  mark,
  warning,
  onAllTypes,
  onWho,
}: {
  form: NewJobForm;
  draft: NewJobDraft;
  view: WhoView;
  /** Which part of "Who is it for?" shows. */
  who: WhoPart;
  fields: CustomerFields;
  /** For the main button, which goes to this part by moving the page. */
  mark: (place: "jobType" | "who") => ViewProps;
  /** They have an open job already. */
  warning: ReactNode;
  onAllTypes: () => void;
  /** Opens the list of who can go. */
  onWho: () => void;
}) {
  return (
    <>
      <WhoIsIt form={form} draft={draft} fields={fields} who={who} />
      {warning}
      <View {...mark("jobType")} style={PARTS}>
        <JobTypeRow form={form} draft={draft} label="newJob.what" onMore={onAllTypes} />
      </View>
      <WhenPills form={form} draft={draft} />
      <View {...mark("who")}>
        <WhoGoes form={form} view={view} onAllTechs={onWho} />
      </View>
      <Extras form={form} draft={draft} />
    </>
  );
}

const PARTS = { gap: space.lg } as const;
