// Job Offer / Offer / New (design/mobile/job-offer): job type, urgency and time; never the
// address or phone before accepting (F2). Area and distance (B62): "Brooklyn · 2.4 mi · Now".
// Map and countdown wait on B82, B22.
import { DEFAULT_LOCALE, type OfferView } from "@jovi/shared";
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Redirect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { Message } from "../components/Message";
import { StateView } from "../components/StateView";
import { useOffer } from "../hooks/use-offer";
import { useOfferDistance } from "../hooks/use-offer-distance";
import { type OfferCard, offerCard, offerMeta, offlineText } from "../offer";
import { jobRoute } from "../routes";
import { screenState } from "../screen-state";

/** The tech's own zone: the business zone is not on the device yet (shape.md). */
const zone = { locale: DEFAULT_LOCALE, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };

export function OfferScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { offer, errorCode, accept, pass, answer } = useOffer(businessId, jobId);
  const miles = useOfferDistance(businessId, jobId, offer.data?.state === "open");

  if (answer?.kind === "taken" || answer?.kind === "gone") {
    const taken = answer.kind === "taken";
    return (
      <Message
        title={taken ? t("techJob.taken") : t("techJob.gone")}
        body={taken ? t("techJob.takenBody") : null}
      />
    );
  }
  const state = screenState({
    isPending: offer.isPending,
    hasData: offer.data !== undefined,
    errorCode,
  });
  if (state === "gone") return <Message title={t("techJob.gone")} />;
  if (state !== "ready" || !offer.data) {
    return (
      <SafeAreaView style={styles.screen}>
        <StateView
          state={state === "ready" ? "loading" : state}
          onRetry={() => void offer.refetch()}
        />
      </SafeAreaView>
    );
  }

  const card = offerCard(offer.data, zone, miles);
  if (card.kind === "accepted") return <Redirect href={jobRoute(businessId, jobId)} />;
  if (card.kind === "gone") return <Message title={t("techJob.gone")} />;

  const shown: OfferView = offer.data;
  return (
    <OpenOffer
      card={card}
      answer={answer}
      busy={accept.isPending || pass.isPending}
      accepting={accept.isPending}
      passing={pass.isPending}
      onAccept={() => accept.mutate(shown)}
      onPass={() => pass.mutate()}
    />
  );
}

/** The open offer card: what the tech sees before accepting, and Pass or Accept job. */
function OpenOffer({
  card,
  answer,
  busy,
  accepting,
  passing,
  onAccept,
  onPass,
}: {
  card: Extract<OfferCard, { kind: "open" }>;
  answer: ReturnType<typeof useOffer>["answer"];
  busy: boolean;
  accepting: boolean;
  passing: boolean;
  onAccept: () => void;
  onPass: () => void;
}) {
  const offline = offlineText(answer);
  const parts = offerMeta(card, {
    miles: (miles) => t("techJob.offerMiles", { miles }),
    now: t("techJob.now"),
  });
  const meta = (card.urgent ? [t("techJob.urgent"), ...parts] : parts).join(" · ");
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.label}>{t("techJob.offer")}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {card.jobType}
        </Text>
        <Text style={[styles.meta, card.urgent && styles.urgent]}>{meta}</Text>
        <Text style={styles.locked}>{t("techJob.locked")}</Text>
        {offline ? <Text style={styles.problem}>{t(offline)}</Text> : null}
        {answer?.kind === "failed" ? (
          <Text style={styles.problem}>{errorMessage(answer.error)}</Text>
        ) : null}
        <View style={styles.buttons}>
          <View style={styles.pass}>
            <Button
              variant="tinted"
              label={t("techJob.pass")}
              disabled={busy}
              loading={passing}
              onPress={onPass}
            />
          </View>
          <View style={styles.accept}>
            <Button
              variant="accent"
              label={t("techJob.accept")}
              disabled={busy}
              loading={accepting}
              onPress={onAccept}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "flex-end",
    padding: space.lg,
    backgroundColor: colors.background,
  },
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  title: { ...textStyles.largeTitle, color: colors.ink },
  meta: { ...textStyles.callout, color: colors.inkMuted },
  urgent: { color: colors.danger },
  locked: { ...textStyles.footnote, color: colors.inkMuted, marginTop: space.md },
  problem: { ...textStyles.footnote, color: colors.danger },
  buttons: { flexDirection: "row", gap: space.md, marginTop: space.lg },
  pass: { flex: 1 },
  accept: { flex: 2 },
});
