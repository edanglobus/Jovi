// Owner job (specs/2026-12-27-2100-job-pages): one open job. Who it is for, what is happening with it, where, and its
// money, with the one main button fixed at the bottom. The Tech share row opens the sheet (S.5). What shows is decided in
// ../owner-job.ts. B198 adds the given-back banner; B311 the Edit job button (design 252:8929), B522 Close job,
// B584 Assign; a job that is done by now is Past job. The other dispatch buttons are another item.
import { type JobDetail, type JobPercentPreview, tokens } from "@jovi/shared";
import {
  Button,
  Card,
  FormNote,
  GroupCard,
  HeadCard,
  Icon,
  InfoRow,
  ListRow,
  PageFooter,
  themed,
  useColors,
} from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type Href, Redirect, useRouter } from "expo-router";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { CancelJobSheet, useCancelJob } from "../../cancel-job";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import { jobSteps } from "../../job-steps";
import { NextTimeCard } from "../../next-time-note";
import { pastJobRoute } from "../../past-job";
import { BackPage, ReadNote } from "../../shell";
import { changeTechRoute, whoTakesItRoute } from "../../who-takes-it";
import { JobContact } from "../components/JobContact";
import { OpenJobTabs } from "../components/OpenJobTabs";
import { TechShareSheet } from "../components/TechShareSheet";
import { useOwnerJob } from "../hooks/use-owner-job";
import { jobNow } from "../job-now";
import {
  canCancelJob,
  closeJobButton,
  editJobButton,
  type JobHolder,
  type OwnerJobRow,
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
    <InItsLook
      job={job}
      share={share}
      holder={holder}
      timeZone={timeZone}
      onShare={() => setSheet("open")}
      onCancel={() => cancel.open(job)}
      onNoteRemoved={owner.refetch}
      sheet={
        sheet === "open" ? (
          <ShareSheet
            businessId={businessId}
            jobId={jobId}
            saved={share}
            onClose={() => setSheet("shut")}
            onLeft={() => setSheet("left")}
          />
        ) : null
      }
    />
  );
}

/** The two looks stand side by side until B920 (ADR 0028). */
function InItsLook(props: ComponentProps<typeof OpenJobTabs>) {
  return useIsNewLook() ? <OpenJobTabs {...props} /> : <OpenJob {...props} />;
}

/** A job that closed meanwhile has no share to change: back to where they came from. */
function ShareSheet({
  onLeft,
  ...sheet
}: Omit<ComponentProps<typeof TechShareSheet>, "onLeave"> & { onLeft: () => void }) {
  const router = useRouter();
  return (
    <TechShareSheet
      {...sheet}
      onLeave={(text) => {
        onLeft();
        Alert.alert(text);
        router.back();
      }}
    />
  );
}

function JobPage(props: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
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

/** The one thing that waits for the owner: a tech, or the close once the tech is there. */
function mainOf(
  assign: Href | null,
  close: ReturnType<typeof closeJobButton>,
): { label: string; route: Href } | null {
  if (assign) return { label: t("whoTakesIt.assign"), route: assign };
  return close?.isMain ? close : null;
}

function Money({ rows, onShare }: { rows: OwnerJobRow[]; onShare: () => void }) {
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("ownerJob.money")}>
      {rows.map(({ key, label, value, opens }) => (
        // One stop for a screen reader, also when it can't be pressed.
        <ListRow
          key={key}
          accessible
          title={label}
          {...(key === "price" ? { amount: value } : { line: value })}
          {...(opens && { onPress: onShare })}
        />
      ))}
    </GroupCard>
  );
}

function OpenJob({
  job,
  share,
  holder,
  timeZone,
  sheet,
  onShare,
  onCancel,
  onNoteRemoved,
}: {
  job: JobDetail;
  share: JobPercentPreview;
  holder: JobHolder;
  timeZone: string;
  /** The Tech share sheet, while it is open. */
  sheet: ReactNode;
  onShare: () => void;
  onCancel: () => void;
  onNoteRemoved: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const { id: jobId, businessId } = job;
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const ctx = { timeZone, now: new Date() };
  const view = ownerJobView(job, share.followPercent, ctx, holder);
  const now = jobNow(job, ctx, job.techId !== null && job.techId === signedIn?.userId);
  const edit = editJobButton(job, businesses);
  const close = closeJobButton(job, businesses);
  const assign = whoTakesItRoute(job, businessId, businesses);
  const change = changeTechRoute(job, businessId, businesses);
  const main = mainOf(assign, close);
  return (
    <JobPage
      title={view.title}
      subtitle={view.header}
      footer={
        main ? (
          <PageFooter bottomInset={bottom}>
            <Button onPress={() => router.push(main.route)}>{main.label}</Button>
          </PageFooter>
        ) : undefined
      }
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: (main ? 0 : bottom) + tokens.space[4] },
        ]}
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
        <HeadCard
          steps={jobSteps(job.status) ?? undefined}
          {...now}
          end={
            change ? (
              <Button
                variant="secondary"
                size="sm"
                aria-label={t("whoTakesIt.changeTitle")}
                onPress={() => router.push(change)}
              >
                {t("whoTakesIt.change")}
              </Button>
            ) : undefined
          }
        />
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
        <Money rows={view.rows} onShare={onShare} />
        <EstimateCard businessId={businessId} jobId={jobId} status={job.status} />
        <InvoiceCard businessId={businessId} job={job} />
        {close && !close.isMain ? (
          <Button variant="secondary" onPress={() => router.push(close.route)}>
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
      {sheet}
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
