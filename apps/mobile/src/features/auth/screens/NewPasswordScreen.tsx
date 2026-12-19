import { Button, colors, space, TextField, textStyles } from "@jovi/ui";
import { Redirect } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeBoxes } from "../components/CodeBoxes";
import { emailLoginDraft } from "../email-login-draft";
import { useNewPassword } from "../hooks/use-new-password";

/** Design: new-log-in-without-phone-code/log-in-new-password-default.png (B132) */
export function NewPasswordScreen() {
  const draft = emailLoginDraft.read("reset");
  // Opened with no reset in memory (app restarted): start again from Forgot password.
  if (!draft) return <Redirect href="/forgot-password" />;
  return <NewPassword name={draft.name} sentAt={draft.sentAt} />;
}

function NewPassword({ name, sentAt }: { name: string; sentAt: Date }) {
  const reset = useNewPassword(name, sentAt);
  return (
    <AuthScreen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>
            {t("auth.newPassword.title")}
          </Text>
          <Text style={styles.body}>{t("auth.newPassword.body")}</Text>
        </View>
        <CodeBoxes
          digits={reset.digits}
          onChange={reset.change}
          hasError={reset.error !== null}
          editable={!reset.busy}
          accessibilityLabel={t("auth.code.label")}
        />
        {reset.wait ? (
          <Text style={styles.body}>{t("auth.emailCode.resendIn", { time: reset.wait })}</Text>
        ) : (
          <Text accessibilityRole="button" style={styles.link} onPress={() => void reset.resend()}>
            {t("auth.code.resend")}
          </Text>
        )}
        <TextField
          label={t("auth.newPassword.label")}
          helper={t("auth.newPassword.helper")}
          ltr
          value={reset.password}
          onChangeText={reset.changePassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {reset.error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {reset.error}
          </Text>
        ) : null}
        <Button
          variant="accent"
          label={t("auth.newPassword.save")}
          loading={reset.busy}
          disabled={!reset.complete}
          onPress={() => void reset.submit()}
        />
      </ScrollView>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, paddingBottom: space.xxl },
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
  link: { ...textStyles.callout, color: colors.accent },
  error: { ...textStyles.footnote, color: colors.danger },
});
