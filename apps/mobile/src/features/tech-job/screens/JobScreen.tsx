// Job Flow / Job status (design/mobile/job-flow): the address, who to call and one next step
// (F3), then Close job or Customer canceled (B19), or Give job back before arriving (B115). The
// map and route wait on the Maps key (B82); Message waits on customer SMS (B30). A move saved
// offline shows the Job status Offline card (design technician-state-coverage) and the next step
// from its status (B94). A job the owner canceled shows the canceled view (B244).
import { activeJobStatuses, callUrl } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { askCanceled } from "../canceled";
import { jobCloseState } from "../close-outbox";
import { CanceledJob } from "../components/CanceledJob";
import { JobDetails } from "../components/JobDetails";
import { LocationDenied, LocationExplainer } from "../components/LocationViews";
import { Message } from "../components/Message";
import { StateView } from "../components/StateView";
import { useCanceledJob } from "../hooks/use-canceled-job";
import { useCloseOutbox } from "../hooks/use-close-outbox";
import { useJobWork } from "../hooks/use-job-work";
import { closeRoute, handBackRoute } from "../routes";
import { screenState } from "../screen-state";
import { directionsUrl, jobButtons, mayClose } from "../work";

export function JobScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { work, pending, errorCode, moveTo, moving, moved, location } = useJobWork(
    businessId,
    jobId,
  );
  const [linkFailed, setLinkFailed] = useState(false);
  const router = useRouter();
  const closer = mayClose(useSignedIn()?.businesses ?? {}, businessId);
  const saved = jobCloseState(useCloseOutbox(), jobId);
  // "gone" comes before held data: a 404 must not leave the address and phone on screen (8.6).
  const state = screenState({
    isPending: work.isPending,
    hasData: work.data !== undefined,
    errorCode,
  });
  if (state === "gone") return <Gone ask={askCanceled(errorCode, businessId, jobId)} />;
  if (state !== "ready" || !work.data) {
    return (
      <SafeAreaView style={[styles.screen, styles.page]}>
        <StateView
          state={state === "ready" ? "loading" : state}
          onRetry={() => void work.refetch()}
        />
      </SafeAreaView>
    );
  }

  // Asked on "On the way" (B87): the views stand in place of the job until answered, and only
  // while the job is ready (a 404 or 403 above wins).
  if (location.view?.kind === "explainer") {
    return <LocationExplainer busy={moving} onAnswer={location.explainer} />;
  }
  if (location.view?.kind === "denied") return <LocationDenied onAnswer={location.denied} />;

  // No app for the link (no maps or dialer): say so instead of failing quietly (errors.md).
  const open = (url: string) => {
    setLinkFailed(false);
    Linking.openURL(url).catch(() => setLinkFailed(true));
  };
  const { job, jobType, customer } = work.data;
  // A saved move is where the tech is: its status sets what shows and the next step.
  const status = pending?.status ?? job.status;
  // Close job needs job.close; without it the arrived job shows no button (the API decides).
  // Give job back needs the server, so it hides while a move of this job waits (B115).
  const { step, customerCanceled, handBack } = jobButtons(
    status,
    closer,
    saved.hideClose,
    pending !== null,
  );
  const os = Platform.OS === "ios" ? "ios" : "android";
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <PendingCard pending={pending} />
        <View style={styles.card}>
          <Text style={styles.label}>{t("techJob.headingTo")}</Text>
          <Text style={styles.address}>{job.address}</Text>
          <StatusLine status={status} />
        </View>
        <View style={[styles.card, styles.bottom]}>
          <Text style={styles.accentLabel}>{t("techJob.yourCustomer")}</Text>
          <Text accessibilityRole="header" style={styles.name}>
            {customer.name ?? customer.phone}
          </Text>
          <Text style={styles.muted}>{jobType.name}</Text>
          <View style={styles.links}>
            <View style={styles.link}>
              <Button
                variant="tinted"
                label={t("techJob.directions")}
                onPress={() => open(directionsUrl(job.address, os))}
              />
            </View>
            <View style={styles.link}>
              <Button
                variant="tinted"
                label={t("techJob.call")}
                onPress={() => open(callUrl(customer.phone))}
              />
            </View>
          </View>
          {linkFailed ? <Text style={styles.problem}>{t("techJob.linkFailed")}</Text> : null}
          <MoveNote moved={moved} />
          {saved.showSaved ? <Text style={styles.note}>{t("techJob.closeSaved")}</Text> : null}
          <JobActions
            step={step}
            moving={moving}
            customerCanceled={customerCanceled}
            handBack={handBack}
            onStep={(to) => {
              if (to === "close") router.push(closeRoute(businessId, jobId, "done"));
              else moveTo(to);
            }}
            onCanceled={() => router.push(closeRoute(businessId, jobId, "canceled"))}
            onHandBack={() => router.push(handBackRoute(businessId, jobId))}
          />
        </View>
        <JobDetails work={work.data} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** A not_found may be a job the owner canceled: ask once, then show it or the old message. */
function Gone({ ask }: { ask: Parameters<typeof useCanceledJob>[0] }) {
  const canceled = useCanceledJob(ask);
  if (canceled.isPending) {
    return (
      <SafeAreaView style={[styles.screen, styles.page]}>
        <StateView state="loading" onRetry={() => undefined} />
      </SafeAreaView>
    );
  }
  if (canceled.outcome?.kind === "canceled") return <CanceledJob job={canceled.outcome.job} />;
  return <Message title={t("techJob.noJob")} />;
}

type Buttons = ReturnType<typeof jobButtons>;

/** The next step, then Customer canceled and Give job back as links. */
function JobActions({
  step,
  moving,
  customerCanceled,
  handBack,
  onStep,
  onCanceled,
  onHandBack,
}: Buttons & {
  moving: boolean;
  onStep: (to: NonNullable<Buttons["step"]>["to"]) => void;
  onCanceled: () => void;
  onHandBack: () => void;
}) {
  return (
    <>
      {step ? (
        <Button
          variant="accent"
          label={t(step.label)}
          loading={moving}
          onPress={() => onStep(step.to)}
        />
      ) : null}
      {customerCanceled ? (
        <Button variant="ghost" label={t("techJob.customerCanceled")} onPress={onCanceled} />
      ) : null}
      {handBack ? (
        <Button variant="ghost" label={t("techJob.handBack.open")} onPress={onHandBack} />
      ) : null}
    </>
  );
}

function StatusLine({ status }: { status: string }) {
  if (!activeStatus(status)) return null;
  return <Text style={styles.status}>{t(`techJob.status.${status}`)}</Text>;
}

/** Job status Offline: a move of this job waits on the phone. */
function PendingCard({ pending }: { pending: ReturnType<typeof useJobWork>["pending"] }) {
  if (!pending) return null;
  return (
    <View style={styles.card} accessibilityRole="alert">
      <Text style={styles.label}>{t("techJob.pending.label")}</Text>
      <Text style={styles.address}>{pending.title}</Text>
      <Text style={styles.muted}>{pending.body}</Text>
    </View>
  );
}

/** What the last status move answered, if it needs words. */
function MoveNote({ moved }: { moved: ReturnType<typeof useJobWork>["moved"] }) {
  if (moved?.kind === "reload") return <Text style={styles.note}>{t("techJob.moved")}</Text>;
  if (moved?.kind === "offline") return <Text style={styles.problem}>{t("techJob.offline")}</Text>;
  if (moved?.kind === "failed") {
    return <Text style={styles.problem}>{errorMessage(moved.error)}</Text>;
  }
  return null;
}

const activeStatus = (status: string): status is (typeof activeJobStatuses)[number] =>
  (activeJobStatuses as readonly string[]).includes(status);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  page: { padding: space.lg, gap: space.lg },
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  bottom: { gap: space.md },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  accentLabel: { ...textStyles.subhead, color: colors.accent },
  address: { ...textStyles.headline, color: colors.ink },
  status: { ...textStyles.subhead, color: colors.accent },
  name: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  links: { flexDirection: "row", gap: space.md },
  link: { flex: 1 },
  note: { ...textStyles.footnote, color: colors.inkMuted, textAlign: "center" },
  problem: { ...textStyles.footnote, color: colors.danger, textAlign: "center" },
});
