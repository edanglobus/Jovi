import { welcomeWays } from "@jovi/shared";
import { Button, colors, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Image, StyleSheet, Text, View } from "react-native";
import { config } from "../../../config";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { authSizes } from "../components/sizes";

const mark = require("../../../../assets/app-mark.png");

/** Design: new-log-in-without-phone-code/log-in-welcome-no-phone-code.png (B132) */
export function WelcomeScreen() {
  const router = useRouter();
  const ways = welcomeWays(config);
  return (
    <AuthScreen back={false}>
      <View style={styles.brand}>
        <Image source={mark} style={styles.mark} accessibilityIgnoresInvertColors />
        <Text style={styles.wordmark}>{t("app.name").toLowerCase()}</Text>
      </View>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("auth.welcome.title")}
        </Text>
        <Text style={styles.body}>{t("auth.welcome.body")}</Text>
      </View>
      <View style={styles.actions}>
        {/* No phone code in V0 (B132). Log in by email or username comes with B44, behind the
            flag until then; Create account is always there. */}
        {ways.includes("log_in") ? (
          <Button variant="accent" label={t("auth.welcome.logIn")} onPress={() => undefined} />
        ) : null}
        <Button
          variant={ways.includes("log_in") ? "tinted" : "accent"}
          label={t("auth.welcome.createAccount")}
          onPress={() => router.push("/create-account")}
        />
      </View>
      <View style={styles.footer}>
        <Text style={styles.terms}>{t("auth.welcome.terms")}</Text>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.xxxl },
  mark: {
    width: authSizes.welcomeMark,
    height: authSizes.welcomeMark,
    borderRadius: authSizes.welcomeMarkRadius,
  },
  wordmark: { ...textStyles.title1, color: colors.ink },
  copy: { gap: space.lg, paddingTop: space.xxxl },
  title: { ...textStyles.largeTitle, color: colors.ink },
  body: { ...textStyles.body, color: colors.ink },
  actions: { gap: space.md },
  footer: {
    flex: 1,
    justifyContent: "flex-end",
    paddingBottom: space.xxl,
  },
  terms: {
    ...textStyles.footnote,
    color: colors.inkMuted,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    paddingTop: space.lg,
  },
});
