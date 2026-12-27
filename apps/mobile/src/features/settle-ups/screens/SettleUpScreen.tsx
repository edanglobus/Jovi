// One settle-up (design new-settle-ups-job-share-and-give-backs S.2): who closed it, its totals,
// its jobs (a job opens its read-only screen) and Export. Nothing here changes the settle-up. A tech
// opens their own one from My settle-ups (B317), with the words from their side.
import {
  LegacyButton as Button,
  PressArea,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { BackPage, useBusinessName } from "../../shell";
import { useSettleUp } from "../hooks/use-settle-up";
import { openSettleUpAs } from "../my-settle-ups";
import {
  jobsShown,
  type SettleUpExportState,
  type SettleUpsState,
  type SettleUpView,
  settleUpHeader,
  settleUpJobRoute,
  settleUpTotalRows,
} from "../settle-ups";

export function SettleUpScreen() {
  const signedIn = useSignedIn();
  const { settlementId, businessId, side } = useLocalSearchParams<{
    settlementId: string;
    businessId?: string;
    side?: string;
  }>();
  if (!signedIn || typeof settlementId !== "string") return null;
  const opener = openSettleUpAs(signedIn.businesses, signedIn.userId, { businessId, side });
  if (!opener) return null;
  return (
    <SettleUp
      businessId={opener.businessId}
      settlementId={settlementId}
      techUserId={opener.techUserId}
    />
  );
}

/** techUserId: set when the tech opens their own settle-up; null for the owner. */
function SettleUp({
  businessId,
  settlementId,
  techUserId,
}: {
  businessId: string;
  settlementId: string;
  techUserId: string | null;
}) {
  const styles = useStyles();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const one = useSettleUp(businessId, settlementId);
  const businessName = useBusinessName(techUserId ?? "", businessId, techUserId !== null);
  const view: SettleUpView =
    techUserId === null ? { side: "owner" } : { side: "tech", businessName };
  const parent =
    techUserId === null
      ? ({ label: t("settleUps.title"), href: "/settle-ups" } as const)
      : ({ label: t("mySettleUps.title"), href: "/settle-ups/mine" } as const);
  const [expanded, setExpanded] = useState(false);
  const detail = one.detail;

  if (!detail) {
    return (
      <BackPage title={t("settleUps.one")} parent={parent}>
        <NotLoaded state={one.state} retry={one.retry} />
      </BackPage>
    );
  }

  const header = settleUpHeader(detail, new Date(), view);
  const jobs = jobsShown(detail.jobs, expanded, detail.timeZone);

  return (
    <BackPage title={header.title} subtitle={header.subtitle} parent={parent}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.muted}>{header.closedLine}</Text>
        <View style={styles.card}>
          {settleUpTotalRows(detail, view).map((row) => (
            <View key={row.key} style={[styles.totalRow, row.key === "paid" && styles.separated]}>
              <Text style={row.key === "paid" ? styles.headline : styles.body}>{row.label}</Text>
              <Text style={row.key === "paid" ? styles.headline : styles.body}>{row.value}</Text>
            </View>
          ))}
        </View>
        <View>
          <Text style={styles.headline}>{jobs.title}</Text>
          <Text style={styles.muted}>{t("settleUps.jobsHint")}</Text>
        </View>
        <View style={styles.card}>
          {jobs.rows.map((row, index) => (
            <PressArea
              key={row.jobId}
              accessibilityRole="button"
              accessibilityLabel={`${row.title}, ${row.subtitle}, ${row.amount}`}
              onPress={() => router.push(settleUpJobRoute(row.jobId))}
              style={[styles.jobRow, index > 0 && styles.separated]}
            >
              <View style={styles.rowText}>
                <Text style={styles.headline}>{row.title}</Text>
                <Text style={styles.muted}>{row.subtitle}</Text>
              </View>
              <Text style={styles.headline}>{row.amount}</Text>
              <Text style={styles.chevron}>›</Text>
            </PressArea>
          ))}
          {jobs.moreLabel ? (
            <PressArea
              accessibilityRole="button"
              onPress={() => setExpanded(true)}
              style={[styles.jobRow, styles.separated]}
            >
              <Text style={styles.link}>{jobs.moreLabel}</Text>
            </PressArea>
          ) : null}
        </View>
        <ExportError state={one.exportState} />
      </ScrollView>
      <View style={{ paddingBottom: bottom + space.lg }}>
        <Button
          variant="accent"
          label={one.exportState === "exporting" ? t("history.exporting") : t("settleUps.export")}
          disabled={one.exportState === "exporting"}
          onPress={one.runExport}
        />
      </View>
    </BackPage>
  );
}

function NotLoaded({ state, retry }: { state: SettleUpsState; retry: () => void }) {
  if (state === "loading")
    return <StateCard tone="neutral" title={t("settleUps.oneLoading")} inline />;
  if (state === "offline") {
    return (
      <StateCard
        tone="warning"
        title={t("history.offline")}
        body={t("history.offlineBody")}
        action={{ label: t("history.checkConnection"), onPress: retry }}
        inline
      />
    );
  }
  if (state === "refused") {
    return (
      <StateCard
        tone="neutral"
        title={t("settleUps.refused")}
        action={{ label: t("history.retry"), onPress: retry }}
        inline
      />
    );
  }
  return (
    <StateCard
      tone="danger"
      title={t("settleUps.oneFailed")}
      body={t("history.failedBody")}
      action={{ label: t("history.retry"), onPress: retry }}
      inline
    />
  );
}

/** The existing export error words; the button stays tappable. */
function ExportError({ state }: { state: SettleUpExportState }) {
  if (state === "offline") {
    return (
      <StateCard
        tone="warning"
        title={t("history.offline")}
        body={t("history.offlineBody")}
        inline
      />
    );
  }
  if (state !== "failed") return null;
  return (
    <StateCard
      tone="danger"
      title={t("history.exportFailed")}
      body={t("history.exportFailedBody")}
      inline
    />
  );
}

const useStyles = themed((colors) => ({
  content: { gap: space.md, paddingBottom: space.lg },
  card: {
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: space.sm },
  jobRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  separated: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  rowText: { flex: 1, gap: space.xs },
  body: { ...textStyles.body, color: colors.legacy.ink },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  link: { ...textStyles.headline, color: colors.legacy.accent },
  chevron: { ...textStyles.body, color: colors.legacy.inkFaint },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
