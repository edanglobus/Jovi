// Owner job (design S.4 owner-job-given-back-default): one open job's header, and the Status,
// Price and Tech share rows; the Tech share row opens the sheet (S.5). What shows is decided in
// ../owner-job.ts. B198 adds the given-back banner; B311 the Edit job button (design 252:8929), B522 Close job,
// B584 Assign; a job that is done by now is Past job. The other dispatch buttons are another item.
import { type JobDetail, type JobPercentPreview, tokens } from "@jovi/shared";
import {
  Button,
  Card,
  FormNote,
  GroupCard,
  Icon,
  InfoRow,
  ListRow,
  themed,
  useColors,
} from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CancelJobSheet, useCancelJob } from "../../cancel-job";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import { NextTimeCard } from "../../next-time-note";
import { pastJobRoute } from "../../past-job";
import { BackPage, ReadNote } from "../../shell";
import { changeTechRoute, whoTakesItRoute } from "../../who-takes-it";
import { JobContact } from "../components/JobContact";
import { TechShareSheet } from "../components/TechShareSheet";
import { useOwnerJob } from "../hooks/use-owner-job";
import {
  canCancelJob,
  closeJobButton,
  editJobButton,
  type JobHolder,
  type OwnerJobStateCard,
  ownerJobStateCard,
  ownerJobView,
} from "../owner-job";

/** "left": on the way back, where a Redirect would take the page behind this one. */
type Sheet = "shut" | "open" | "left";

export function OwnerJobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const client = useQueryClient();
  // Every list that shows the job, and this page; the sheet doesn't wait for them.
  const cancel = useCancelJob(businessId, async () => void client.invalidateQueries());
  return (
    <>
      <OwnerJob businessId={businessId} jobId={jobId} cancel={cancel} />
      {/* Beside the page: the job reads again as canceled or done while the sheet says so. */}
      <CancelJobSheet cancel={cancel} />
    </>
  );
}

function OwnerJob({
  businessId,
  jobId,
  cancel,
}: {
  businessId: string;
  jobId: string;
  cancel: ReturnType<typeof useCancelJob>;
}) {
  const owner = useOwnerJob(businessId, jobId);
  const [sheet, setSheet] = useState<Sheet>("shut");

  const { job, share, timeZone, holder } = owner;
  // It closes with a refusal and when an owner gets the job, and doesn't open again by itself.
  if (sheet === "open" && (owner.state !== "ready" || holder === "owner")) setSheet("shut");
  // Before the other reads count: the API refuses the tech share of a closed job.
  if (job?.status === "done" && sheet === "shut" && !cancel.job) {
    return <Redirect href={pastJobRoute(jobId, businessId)} />;
  }
  const isCanceled = job?.status === "canceled" && sheet === "shut";
  if (isCanceled || owner.state !== "ready" || !job || !share || !timeZone) {
    const state = owner.state === "ready" ? "loading" : owner.state;
    const card = ownerJobStateCard(isCanceled ? "canceled" : state);
    return (
      <NoJob card={isCanceled ? { ...card, body: cancel.line } : card} onRetry={owner.refetch} />
    );
  }

  return (
    <OpenJob
      job={job}
      share={share}
      holder={holder}
      timeZone={timeZone}
      sheet={sheet}
      onSheet={setSheet}
      onCancel={() => cancel.open(job)}
      onNoteRemoved={owner.refetch}
    />
  );
}

function JobPage(props: { title: string; subtitle?: string; children: ReactNode }) {
  return <BackPage {...props} parent={{ label: t("tabs.jobs"), href: "/jobs" }} />;
}

/** While the job loads or can't show, the page's title is what it says. */
function NoJob({ card, onRetry }: { card: OwnerJobStateCard; onRetry: () => void }) {
  return (
    <JobPage title={card.title}>
      {card.body ? (
        <ReadNote
          text={card.body}
          isError={card.tone === "danger"}
          retry={card.action ? { label: card.action.label, onPress: onRetry } : undefined}
        />
      ) : null}
    </JobPage>
  );
}

function OpenJob({
  job,
  share,
  holder,
  timeZone,
  sheet,
  onSheet,
  onCancel,
  onNoteRemoved,
}: {
  job: JobDetail;
  share: JobPercentPreview;
  holder: JobHolder;
  timeZone: string;
  sheet: Sheet;
  onSheet: (sheet: Sheet) => void;
  onCancel: () => void;
  onNoteRemoved: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { id: jobId, businessId } = job;
  const businesses = useSignedIn()?.businesses ?? {};
  const view = ownerJobView(job, share.followPercent, { timeZone, now: new Date() }, holder);
  const edit = editJobButton(job, businesses);
  const close = closeJobButton(job, businesses);
  const assign = whoTakesItRoute(job, businessId, businesses);
  const change = changeTechRoute(job, businessId, businesses);
  return (
    <JobPage title={view.jobType} subtitle={view.header}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[4] }]}
      >
        {view.addedLine ? <FormNote>{view.addedLine}</FormNote> : null}
        {view.givenBack ? (
          <Card>
            <View style={styles.givenBack}>
              <Icon name="undo" color={colors.status.warning} />
              <View style={styles.fill}>
                <Text style={styles.givenBackTitle}>{view.givenBack.title}</Text>
                <FormNote>{view.givenBack.line}</FormNote>
              </View>
            </View>
          </Card>
        ) : null}
        {view.contact ? <JobContact contact={view.contact} /> : null}
        <NextTimeCard
          businessId={businessId}
          note={job.nextTimeNote}
          timeZone={timeZone}
          onRemoved={onNoteRemoved}
        />
        {view.know.length > 0 ? (
          <GroupCard title={t("techJob.know")}>
            {view.know.map(({ key, ...row }) => (
              <InfoRow key={key} {...row} />
            ))}
          </GroupCard>
        ) : null}
        <GroupCard>
          {view.rows.map(({ key, label, value, hint, opens }) => (
            // One stop for a screen reader, also when it can't be pressed; not around a button.
            <ListRow
              key={key}
              accessible={!(key === "tech" && change)}
              title={label}
              {...(key === "price" ? { line: hint, amount: value } : { line: value })}
              {...(opens && { onPress: () => onSheet("open") })}
              {...(key === "tech" &&
                change && {
                  end: (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t("whoTakesIt.changeTitle")}
                      onPress={() => router.push(change)}
                    >
                      {t("whoTakesIt.change")}
                    </Button>
                  ),
                })}
            />
          ))}
        </GroupCard>
        <EstimateCard businessId={businessId} jobId={jobId} status={job.status} />
        <InvoiceCard businessId={businessId} job={job} />
        {assign ? (
          <Button onPress={() => router.push(assign)}>{t("whoTakesIt.assign")}</Button>
        ) : null}
        {close ? (
          <Button
            variant={close.isMain ? "primary" : "secondary"}
            onPress={() => router.push(close.route)}
          >
            {close.label}
          </Button>
        ) : null}
        {edit ? (
          <Button variant="secondary" onPress={() => router.push(edit.route)}>
            {edit.label}
          </Button>
        ) : null}
        {canCancelJob(job, businesses) ? (
          <Button variant="quietDestructive" onPress={onCancel}>
            {t("board.actions.cancel")}
          </Button>
        ) : null}
      </ScrollView>
      {sheet === "open" ? (
        <TechShareSheet
          businessId={businessId}
          jobId={jobId}
          saved={share}
          onClose={() => onSheet("shut")}
          onLeave={(text) => {
            onSheet("left");
            Alert.alert(text);
            router.back();
          }}
        />
      ) : null}
    </JobPage>
  );
}

const useStyles = themed((colors) => ({
  fill: { flex: 1 },
  content: { gap: tokens.space[4] },
  givenBack: { flexDirection: "row", gap: tokens.space[3] },
  givenBackTitle: {
    ...tokens.text.body,
    fontWeight: "500",
    color: colors.text.primary,
  },
}));
