// History & Export / History (design owner-companion-history-and-export and its states): one card
// per year, then its months newest first with the settlement pill; a month opens Month detail.
import {
  LegacyButton as Button,
  Notice,
  PressArea,
  radius,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { Fragment } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type TextKey, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { BackPage } from "../../shell";
import { type ArchiveState, monthRoute } from "../archive";
import { SettlementPill } from "../components/SettlementPill";
import { historyBusiness } from "../history";
import { useHistoryMonths } from "../hooks/use-history-months";

export function HistoryScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? historyBusiness(signedIn.businesses) : null;
  if (!businessId || !signedIn) return null;
  const canChangeDay = signedIn.businesses[businessId]?.includes("business.manage") ?? false;
  return <History businessId={businessId} canChangeDay={canChangeDay} />;
}

interface StateLook {
  title: TextKey;
  body?: TextKey;
  action?: TextKey;
  tone: "plain" | "danger" | "warning";
}

const looks: Record<Exclude<ArchiveState, "ready">, StateLook> = {
  loading: { title: "archive.loading", tone: "plain" },
  empty: { title: "archive.empty", body: "archive.emptyBody", tone: "plain" },
  failed: {
    title: "archive.failed",
    body: "history.failedBody",
    action: "history.retry",
    tone: "danger",
  },
  offline: {
    title: "history.offline",
    body: "history.offlineBody",
    action: "history.checkConnection",
    tone: "warning",
  },
  gone: { title: "history.gone", tone: "plain" },
};

function History({ businessId, canChangeDay }: { businessId: string; canChangeDay: boolean }) {
  const styles = useStyles();
  const router = useRouter();
  const archive = useHistoryMonths(businessId, canChangeDay);
  const { bottom } = useSafeAreaInsets();
  const parent = { label: t("tabs.money"), href: "/money" } as const;

  if (archive.state !== "ready") {
    const look = looks[archive.state];
    const tone =
      look.tone === "danger"
        ? styles.danger
        : look.tone === "warning"
          ? styles.warning
          : styles.surface;
    return (
      <BackPage title={t("archive.title")} parent={parent}>
        <View style={styles.stateBody}>
          <View style={[styles.card, tone]}>
            <Text style={look.body ? styles.headline : styles.muted}>{t(look.title)}</Text>
            {look.body ? <Text style={styles.muted}>{t(look.body)}</Text> : null}
          </View>
        </View>
        {look.action ? (
          <View style={{ paddingBottom: bottom + space.lg }}>
            <Button variant="accent" label={t(look.action)} onPress={archive.retry} />
          </View>
        ) : null}
      </BackPage>
    );
  }

  return (
    <BackPage title={t("archive.title")} subtitle={t("archive.subtitle")} parent={parent}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}>
        {archive.settleUp ? <Notice body={archive.settleUp} /> : null}
        {archive.sections.map((section) => (
          <View key={section.year} style={[styles.card, styles.surface]}>
            <View accessible accessibilityLabel={section.title}>
              <Text style={styles.year}>{section.year}</Text>
              <Text style={styles.muted}>{section.line}</Text>
            </View>
            {section.months.map((row, index) => (
              <Fragment key={row.month}>
                {index > 0 ? <View style={styles.separator} /> : null}
                <PressArea
                  accessibilityRole="button"
                  accessibilityLabel={`${row.title}, ${row.line}, ${row.pillLabel}`}
                  onPress={() => router.push(monthRoute(row.month))}
                  style={styles.row}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{row.title}</Text>
                    <Text style={styles.muted}>{row.line}</Text>
                  </View>
                  <SettlementPill settlement={row.pill} label={row.pillLabel} />
                  <Text style={styles.chevron}>›</Text>
                </PressArea>
              </Fragment>
            ))}
          </View>
        ))}
      </ScrollView>
    </BackPage>
  );
}

const useStyles = themed((colors) => ({
  content: { gap: space.md },
  stateBody: { flex: 1 },
  year: { ...textStyles.title2, color: colors.legacy.ink },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
  },
  surface: { backgroundColor: colors.legacy.surface },
  danger: { backgroundColor: colors.legacy.dangerSoft },
  warning: { backgroundColor: colors.legacy.warningSoft },
  separator: { height: 1, backgroundColor: colors.legacy.separator },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  rowText: { flex: 1, gap: space.xs },
  rowTitle: { ...textStyles.headline, color: colors.legacy.ink },
  chevron: { ...textStyles.body, color: colors.legacy.inkFaint },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
