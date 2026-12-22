// Parts used: "Split preview" card (design/mobile/payment). Loading, failed and offline stay in
// the card and never block Continue. Spec: agent-os/specs/2026-12-14-2105-close-split-preview
import { formatMoney } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { type PreviewView, previewCard } from "../close-preview";

export function SplitPreview({ view, onRetry }: { view: PreviewView; onRetry: () => void }) {
  const card = previewCard(view);
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Text style={styles.headline}>{t("close.preview.title")}</Text>
      {card.kind === "loading" ? <ActivityIndicator color={colors.inkMuted} /> : null}
      {card.kind === "message" ? (
        <>
          <Text style={styles.muted}>{t(card.textKey)}</Text>
          {card.retry ? (
            <Button variant="tinted" label={t("close.preview.retry")} onPress={onRetry} />
          ) : null}
        </>
      ) : null}
      {card.kind === "split" ? (
        <>
          <Row label={t("close.preview.collected")} value={formatMoney(card.collectedCents)} />
          <Row label={t("close.preview.partsBack")} value={formatMoney(card.partsBackCents)} />
          <Row
            label={t("close.preview.cut", { percent: card.percent })}
            value={formatMoney(card.cutCents)}
          />
        </>
      ) : null}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.headline}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted, flexShrink: 1 },
});
