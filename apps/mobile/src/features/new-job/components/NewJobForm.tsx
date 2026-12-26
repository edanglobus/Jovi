// New job (design/v4/ux-review/phone-new-job.png): the rows in order, in a sheet with the main button
// under them. It knows no route, no list of businesses and no role: `form` says what to show.
// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short. Logic: ../hooks/use-new-job.ts
import { SheetPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { draftWords } from "../draft-saver";
import { isBlankDraft } from "../form";
import type { NewJobForm as Form } from "../hooks/use-new-job";
import { BusyDialog } from "./BusyDialog";
import { CustomerRows } from "./CustomerRows";
import { JobTypeRow } from "./JobTypeRow";
import { MorePart } from "./MorePart";
import { NewJobFooter } from "./NewJobFooter";
import { OpenJobWarning } from "./OpenJobWarning";
import { WhenRow } from "./WhenRow";
import { WhoRow } from "./WhoRow";

export function NewJobForm({
  form,
  businessRow,
  onClose,
}: {
  form: Form;
  /** Which business the job is for (B80); null for one business. */
  businessRow: ReactNode;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const { draft, who } = form;
  return (
    <>
      <SheetPage
        title={t("newJob.title")}
        // An empty form has no draft to keep.
        titleEnd={draft && !isBlankDraft(draft) ? draftWords(form.saveFailed).titleEnd : undefined}
        // The draft is kept, so nothing is lost.
        action={{ label: t("newJob.close"), onPress: onClose, disabled: form.sending }}
        footer={<NewJobFooter form={form} onClose={onClose} />}
        bottomInset={bottom}
      >
        {draft && who ? (
          <>
            {businessRow}
            <CustomerRows
              form={form}
              draft={draft}
              warning={
                form.openJob ? (
                  <OpenJobWarning
                    title={t("newJob.openJob.title", {
                      name: form.customer?.name ?? t("newJob.openJob.someone"),
                    })}
                    body={t("newJob.openJob.body")}
                  />
                ) : null
              }
            />
            <JobTypeRow form={form} draft={draft} />
            <WhenRow form={form} draft={draft} />
            <WhoRow form={form} view={who} />
            <MorePart form={form} draft={draft} savedRate={form.savedRate} />
          </>
        ) : null}
      </SheetPage>
      <BusyDialog form={form} />
    </>
  );
}
