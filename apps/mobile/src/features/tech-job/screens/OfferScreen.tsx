// Job Offer / Offer / New (design/mobile/job-offer): job type, urgency and time; never the
// address or phone before accepting (F2). Map, distance and countdown wait on B82, B62, B22.
import { DEFAULT_LOCALE, type OfferView } from "@jovi/shared";
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { Redirect, router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { StateView } from "../components/StateView";
import { jobRoute } from "../hooks/use-job-work";
import { useOffer } from "../hooks/use-offer";
import { offerCard } from "../offer";

/** The tech's own zone: the business zone is not on the device yet (shape.md). */
const zone = { locale: DEFAULT_LOCALE, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };

export function OfferScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { offer, accept, pass, answer } = useOffer(businessId, jobId);

  if (answer?.kind === "taken" || answer?.kind === "gone") {
    const taken = answer.kind === "taken";
    return (
      <Message
        title={taken ? t("techJob.taken") : t("techJob.gone")}
        body={taken ? t("techJob.takenBody") : null}
      />
    );
  }
  if (!offer.data) {
    return (
      <SafeAreaView style={styles.screen}>
        <StateView
          pending={offer.isPending}
          error={offer.error}
          onRetry={() => void offer.refetch()}
        />
      </SafeAreaView>
    );
  }

  const card = offerCard(offer.data, zone);
  if (card.kind === "accepted") return <Redirect href={jobRoute(businessId, jobId)} />;
  if (card.kind === "gone") return <Message title={t("techJob.gone")} body={null} />;

  const shown: OfferView = offer.data;
  const busy = accept.isPending || pass.isPending;
  const meta = [card.urgent ? t("techJob.urgent") : null, card.when ?? t("techJob.now")]
    .filter(Boolean)
    .join(" · ");
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.label}>{t("techJob.offer")}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {card.jobType}
        </Text>
        <Text style={[styles.meta, card.urgent && styles.urgent]}>{meta}</Text>
        <Text style={styles.locked}>{t("techJob.locked")}</Text>
        {answer?.kind === "offline" ? (
          <Text style={styles.problem}>{t("techJob.offline")}</Text>
        ) : null}
        {answer?.kind === "failed" ? (
          <Text style={styles.problem}>{errorMessage(answer.error)}</Text>
        ) : null}
        <View style={styles.buttons}>
          <View style={styles.pass}>
            <Button
              variant="tinted"
              label={t("techJob.pass")}
              disabled={busy}
              loading={pass.isPending}
              onPress={() => pass.mutate()}
            />
          </View>
          <View style={styles.accept}>
            <Button
              variant="accent"
              label={t("techJob.accept")}
              disabled={busy}
              loading={accept.isPending}
              onPress={() => accept.mutate(shown)}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Message({ title, body }: { title: string; body: string | null }) {
  return (
    <SafeAreaView style={[styles.screen, styles.center]}>
      <Text accessibilityRole="header" style={styles.messageTitle}>
        {title}
      </Text>
      {body ? <Text style={styles.meta}>{body}</Text> : null}
      <Button
        variant="tinted"
        label={t("techJob.backToToday")}
        onPress={() => router.replace("/today")}
      />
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
  center: { justifyContent: "center", alignItems: "center", gap: space.md },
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
  messageTitle: { ...textStyles.headline, color: colors.ink, textAlign: "center" },
});
