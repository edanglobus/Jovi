// Today for a tech: their job offers (from notifications, B21). A tap opens the offer.
import { DEFAULT_LOCALE, formatDate } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { isOffline } from "../../auth";
import { useOfferList } from "../hooks/use-offer-list";
import { offerRoute } from "../routes";

const zone = {
  locale: DEFAULT_LOCALE,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
} as const;

export function TechOffers() {
  const offers = useOfferList();

  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("techJob.offers")}
      </Text>
      {offers.isPending ? <Text style={styles.muted}>{t("techJob.loading")}</Text> : null}
      {offers.isError ? (
        <View style={styles.box}>
          <Text style={styles.muted}>
            {isOffline(offers.error) ? t("techJob.offersOffline") : t("techJob.offersFailed")}
          </Text>
          <Button
            variant="tinted"
            label={t("techJob.retry")}
            onPress={() => void offers.refetch()}
          />
        </View>
      ) : null}
      {offers.data?.length === 0 ? <Text style={styles.muted}>{t("techJob.noOffers")}</Text> : null}
      {offers.data?.map((row) => (
        <Pressable
          key={row.jobId}
          accessibilityRole="button"
          style={styles.row}
          onPress={() => router.push(offerRoute(row.businessId, row.jobId))}
        >
          <Text style={styles.rowTitle}>{t("techJob.offer")}</Text>
          <Text style={styles.muted}>{formatDate(row.sentAt, zone)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  title: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  rowTitle: { ...textStyles.headline, color: colors.ink },
});
