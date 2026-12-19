import { colors, IconButton, radius, StateCard, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useLoginSecurity } from "../hooks/use-login-security";

/** Design: new-account-access-and-roles/account-login-and-security-password-set.png, the V0
 * part only (read only; no phone row, devices or remove, B44). */
export function LoginSecurityScreen() {
  const router = useRouter();
  const { view, retry } = useLoginSecurity();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("common.back")}
          onPress={() => router.back()}
        />
      </View>
      {view.state === "ready" ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.title}>
              {view.title}
            </Text>
            <Text style={styles.subtitle}>{view.subtitle}</Text>
          </View>
          <View style={styles.card}>
            {view.rows.map((row, i) => (
              <View key={row.key} style={[styles.row, i > 0 && styles.line]}>
                <Text style={styles.label}>{row.label}</Text>
                <Text style={styles.value}>{row.value}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.footer}>{view.footer}</Text>
        </ScrollView>
      ) : (
        <View style={styles.content}>
          <StateCard
            tone="neutral"
            title={view.state === "loading" ? t("me.login.loading") : view.message}
            action={view.state === "loading" ? null : { label: view.tryAgain, onPress: retry }}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space.lg, paddingTop: space.md },
  content: { gap: space.xl, padding: space.lg },
  copy: { gap: space.sm },
  title: { ...textStyles.largeTitle, color: colors.ink },
  subtitle: { ...textStyles.body, color: colors.inkMuted },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: { gap: space.xs, minHeight: 52, justifyContent: "center", padding: space.lg },
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  value: { ...textStyles.body, color: colors.ink },
  footer: { ...textStyles.footnote, color: colors.inkMuted },
});
