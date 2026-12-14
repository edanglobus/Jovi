// Notification settings (design 150:8016): one business at a time, the person's categories.
import { type Choice, ChoiceChips, colors, radius, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { Header } from "../components/Header";
import { OffBanner } from "../components/OffBanner";
import { StateBox } from "../components/StateBox";
import { SwitchRow } from "../components/SwitchRow";
import { useNotificationSettings } from "../hooks/use-notification-settings";
import { businessChips, firstBusiness, settingRows, visibleSettings } from "../settings";

export function SettingsScreen() {
  const businesses = useSignedIn()?.businesses ?? {};
  const [picked, setPicked] = useState<string | null>(null);
  const businessId = picked ?? firstBusiness(businesses);
  const chips: Choice<string>[] = businessChips(businesses).map((c) => ({
    value: c.businessId,
    label: c.label,
  }));

  return (
    <SafeAreaView style={styles.screen}>
      <Header title={t("notifications.title")} />
      <OffBanner />
      {chips.length > 0 && businessId ? (
        <View style={styles.pad}>
          <ChoiceChips
            label={t("notifications.pickBusiness")}
            choices={chips}
            picked={businessId}
            onPick={(value) => {
              if (value) setPicked(value);
            }}
          />
        </View>
      ) : null}
      {businessId ? <Switches key={businessId} businessId={businessId} /> : null}
    </SafeAreaView>
  );
}

function Switches({ businessId }: { businessId: string }) {
  const businesses = useSignedIn()?.businesses ?? {};
  const { query, view, settings, message, change } = useNotificationSettings(businessId);
  if (view.state !== "ready") {
    return <StateBox state={view.state} onRetry={() => void query.refetch()} />;
  }
  const rows = settingRows(visibleSettings(settings, businesses, businessId));
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {message ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      ) : null}
      <View style={styles.card}>
        {rows.map((row, i) => (
          <View key={row.category} style={i > 0 && styles.line}>
            <SwitchRow row={row} onChange={(on) => void change(row.category, on)} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, gap: space.lg },
  pad: { paddingHorizontal: space.lg },
  content: { gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.xxl },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    overflow: "hidden",
  },
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  message: { ...textStyles.callout, color: colors.danger },
});
