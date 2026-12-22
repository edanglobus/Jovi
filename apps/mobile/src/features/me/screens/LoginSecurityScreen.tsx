import { colors, Icon, IconButton, radius, StateCard, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { YourDataCard } from "../components/YourDataCard";
import { emailChangeDraft } from "../hooks/app-email-change-draft";
import { useLoginSecurity } from "../hooks/use-login-security";
import { openLoginRow } from "../login-security";

/** "Account" on the phone. Design: new-account-access-and-roles/account-login-and-security-password-set.png,
 * the V0 part only (B44), with "Your data" below (B324). Each row opens its edit screen (B278). */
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
              <Pressable
                key={row.key}
                accessibilityRole="button"
                accessibilityLabel={row.accessibilityLabel}
                onPress={() =>
                  openLoginRow(row, { push: (href) => router.push(href), draft: emailChangeDraft })
                }
                style={[styles.row, i > 0 && styles.line]}
              >
                <View style={styles.rowText}>
                  <Text style={styles.label}>{row.label}</Text>
                  <Text style={styles.value}>{row.value}</Text>
                </View>
                {row.chevron ? <Icon name="chevron-forward" color={colors.inkFaint} /> : null}
              </Pressable>
            ))}
          </View>
          <Text style={styles.footer}>{view.footer}</Text>
          <YourDataCard onDelete={() => router.push("/delete-account")} />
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 52,
    padding: space.lg,
  },
  rowText: { flex: 1, gap: space.xs },
  line: { borderTopWidth: 1, borderTopColor: colors.separator },
  label: { ...textStyles.subhead, color: colors.inkMuted },
  value: { ...textStyles.body, color: colors.ink },
  footer: { ...textStyles.footnote, color: colors.inkMuted },
});
