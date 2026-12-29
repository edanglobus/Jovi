// Add a job (B436, design/v4/tech-accounts/phone-add-job.png): a tech adds a job for a business they work
// for. The rows are New job's; what differs is in ../own-job.ts.
import { Button, FormNote, NewGroups, SheetPage, space, themed } from "@jovi/ui";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { CustomerRows } from "../components/CustomerRows";
import { ForBusiness } from "../components/ForBusiness";
import { JobTypeRow } from "../components/JobTypeRow";
import { MorePart } from "../components/MorePart";
import { NewCustomer } from "../components/NewCustomer";
import { OpenJobWarning } from "../components/OpenJobWarning";
import { WhenPills } from "../components/WhenPills";
import { WhenRow } from "../components/WhenRow";
import { draftWords } from "../draft-saver";
import { isBlankDraft, type NewJobDraft } from "../form";
import { closeSheet } from "../hooks/close-sheet";
import { type OwnJobForm, useOwnJob } from "../hooks/use-own-job";
import { addsJobs } from "../new-job-action";

export function AddJobScreen() {
  const styles = useStyles();
  const signedIn = useSignedIn();
  // Asked once: a business that turns the tech off while the form is open must not take the form away.
  const [mayAdd] = useState(() => signedIn !== null && addsJobs(signedIn.businesses));
  if (!signedIn || !mayAdd) return <View style={styles.screen} />;
  return <AddJobSheet key={signedIn.userId} userId={signedIn.userId} />;
}

function AddJobSheet({ userId }: { userId: string }) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const form = useOwnJob({ userId, onAdded: closeSheet });
  const { draft, business } = form;
  const isNewLook = useIsNewLook();
  const isKept = draft !== null && !isBlankDraft(draft) && !form.isFinished;
  return (
    <NewGroups isOn={isNewLook}>
      <SheetPage
        title={t("addJob.title")}
        titleEnd={isKept && !isNewLook ? draftWords(form.saveFailed).titleEnd : undefined}
        {...(business && { note: t("addJob.share") })}
        action={{
          label: t(isNewLook ? "newJob.cancel" : "newJob.close"),
          onPress: closeSheet,
          disabled: form.sending,
        }}
        ground="page"
        footer={<Footer form={form} />}
        bottomInset={bottom}
      >
        {draft ? (
          <View style={[styles.fields, form.sending && styles.locked]}>
            <Parts form={form} draft={draft} isNewLook={isNewLook} />
          </View>
        ) : null}
      </SheetPage>
    </NewGroups>
  );
}

function Parts({
  form,
  draft,
  isNewLook,
}: {
  form: OwnJobForm;
  draft: NewJobDraft;
  isNewLook: boolean;
}) {
  const { business } = form;
  return (
    <>
      <ForBusiness form={form} />
      {isNewLook ? (
        <NewCustomer form={form} draft={draft} />
      ) : (
        <CustomerRows form={form} draft={draft} />
      )}
      {form.openJob ? (
        <OpenJobWarning title={t("addJob.openJob.title")} body={t("addJob.openJob.body")} />
      ) : null}
      {business ? (
        <JobTypeRow
          key={business.id}
          form={form}
          draft={draft}
          emptyLine="addJob.typesEmpty"
          label={isNewLook ? "newJob.what" : "newJob.jobType"}
        />
      ) : null}
      {/* The business has a Change of its own. */}
      {isNewLook ? (
        <WhenPills form={form} draft={draft} />
      ) : (
        <WhenRow form={form} draft={draft} changeLabel="addJob.changeTime" />
      )}
      <MorePart form={form} draft={draft} isOwn />
    </>
  );
}

function Footer({ form }: { form: OwnJobForm }) {
  if (form.ended) {
    return (
      <>
        <FormNote tone="error">{form.ended}</FormNote>
        <Button onPress={closeSheet}>{t("newJob.done")}</Button>
      </>
    );
  }
  const { problem } = draftWords(form.saveFailed);
  return (
    <>
      {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
      {problem ? <FormNote tone="error">{problem}</FormNote> : null}
      <Button
        loading={form.sending}
        loadingLabel={t("working.saving")}
        // Job types first: without them the job type can't be checked or marked.
        disabled={!form.business || !form.jobTypes.isSuccess}
        onPress={form.submit}
      >
        {form.sendLabel}
      </Button>
    </>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg.page },
  // The gap between the parts of a SheetPage.
  fields: { gap: space.lg },
  locked: { pointerEvents: "none" },
}));
