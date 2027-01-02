// New job in the look before Servlex (design/v4/new-job-any-order/phone.png), until B920: what the caller says, in
// any order, in a sheet with the main button under it. It knows no route, no list of businesses and no role: `form`
// says what to show. The new look is NewJobPage.tsx.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order. Logic: ../hooks/use-new-job.ts
import type { MissingPart } from "@jovi/shared";
import { SheetPage } from "@jovi/ui";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { draftWords } from "../draft-saver";
import type { NewJobForm as Form } from "../hooks/use-new-job";
import { techRows } from "../who";
import { BusyDialog } from "./BusyDialog";
import { CustomerRows, type FieldRef } from "./CustomerRows";
import { HasOpenJob, PARTS, useLeave, usePlaces, useTopOnOpenJob } from "./FormFrame";
import { JobTypeRow } from "./JobTypeRow";
import { JobTypesSheet } from "./JobTypesSheet";
import { LatestCustomers } from "./LatestCustomers";
import { MorePart } from "./MorePart";
import { NewJobFooter } from "./NewJobFooter";
import { PriceAndNote } from "./PriceAndNote";
import { TechsSheet } from "./TechsSheet";
import { WhenRow } from "./WhenRow";
import { WhoCard } from "./WhoCard";

export interface NewJobFormProps {
  form: Form;
  /** Which business the job is for (B80); null for one business. */
  businessRow: ReactNode;
  onClose: () => void;
}

export function NewJobForm({ form, businessRow, onClose }: NewJobFormProps) {
  const { bottom } = useSafeAreaInsets();
  const { draft, who, jobTypes } = form;
  const [sheet, setSheet] = useState<"types" | "techs" | null>(null);
  const closeSheet = () => setSheet(null);
  const { scroll, goTo, mark } = usePlaces();
  const phone = useRef<FieldRef>(null);
  const address = useRef<FieldRef>(null);
  const types = jobTypes.data ?? [];
  const leave = useLeave(form, onClose);
  useTopOnOpenJob(form, scroll);

  const goOn = (part: MissingPart) => {
    switch (part) {
      case "phone":
        return phone.current?.focus();
      case "address":
        return address.current?.focus();
      case "jobType":
        return types.length > 0 ? setSheet("types") : goTo("jobType");
      case "questions":
        goTo("jobType");
        return form.showProblems();
      case "time":
        return form.showProblems();
      case "who":
        return goTo("who");
    }
  };
  return (
    <>
      <SheetPage
        title={t("newJob.title")}
        // An empty form has no draft to keep.
        titleEnd={form.isBlank ? undefined : draftWords(form.saveFailed).titleEnd}
        isForm
        action={{ label: t("newJob.close"), onPress: leave.close, disabled: form.sending }}
        footer={
          <NewJobFooter
            form={form}
            onNext={goOn}
            onFinishLater={leave.finishLater}
            onClose={onClose}
          />
        }
        ground="page"
        scrollRef={scroll}
        bottomInset={bottom}
      >
        {draft && who ? (
          <>
            {businessRow}
            <LatestCustomers form={form} />
            <CustomerRows form={form} draft={draft} finder={form} fields={{ phone, address }} />
            <HasOpenJob form={form} />
            <View {...mark("jobType")} style={PARTS}>
              <JobTypeRow form={form} draft={draft} onMore={() => setSheet("types")} />
            </View>
            <WhenRow form={form} draft={draft} />
            <View {...mark("who")}>
              <WhoCard form={form} view={who} onAllTechs={() => setSheet("techs")} />
            </View>
            <PriceAndNote form={form} draft={draft} />
            <MorePart form={form} draft={draft} savedRate={form.savedRate} />
          </>
        ) : null}
      </SheetPage>
      <JobTypesSheet
        open={sheet === "types"}
        types={types}
        picked={draft?.jobTypeId ?? null}
        onPick={form.pickJobType}
        onClose={closeSheet}
      />
      <TechsSheet
        open={sheet === "techs"}
        rows={who ? techRows(who) : []}
        onTap={form.tapTech}
        onClose={closeSheet}
      />
      {leave.dialog}
      <BusyDialog form={form} />
    </>
  );
}
