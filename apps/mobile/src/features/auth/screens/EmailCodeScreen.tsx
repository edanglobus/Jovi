import type { SignUpDetails } from "@jovi/shared";
import { Button, colors, space, textStyles } from "@jovi/ui";
import { Redirect, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeBoxes } from "../components/CodeBoxes";
import { emailLoginDraft } from "../email-login-draft";
import { useEmailCode } from "../hooks/use-email-code";

/** Design: new-log-in-without-phone-code/log-in-email-code-default.png (B132) */
export function EmailCodeScreen() {
  const router = useRouter();
  const draft = emailLoginDraft.read("sign_up");
  // Opened with no sign up in memory (app restarted): start again from Create account.
  if (!draft) return <Redirect href="/create-account" />;
  return <EmailCode details={draft.details} sentAt={draft.sentAt} onEdit={() => router.back()} />;
}

function EmailCode({
  details,
  sentAt,
  onEdit,
}: {
  details: SignUpDetails;
  sentAt: Date;
  onEdit: () => void;
}) {
  const code = useEmailCode(details, sentAt);
  return (
    <AuthScreen>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("auth.emailCode.title")}
        </Text>
        <Text style={styles.body}>
          {t("auth.emailCode.sentTo", { email: details.email })}
          <Text accessibilityRole="link" style={styles.link} onPress={onEdit}>
            {t("auth.code.edit")}
          </Text>
        </Text>
      </View>
      <View style={styles.boxes}>
        <CodeBoxes
          digits={code.digits}
          onChange={code.change}
          hasError={code.error !== null}
          editable={!code.busy}
          accessibilityLabel={t("auth.code.label")}
        />
        {code.error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {code.error}
          </Text>
        ) : null}
      </View>
      {code.wait ? (
        <Text style={styles.body}>{t("auth.emailCode.resendIn", { time: code.wait })}</Text>
      ) : (
        <Text accessibilityRole="button" style={styles.link} onPress={() => void code.resend()}>
          {t("auth.code.resend")}
        </Text>
      )}
      <Button
        variant="accent"
        label={t("auth.emailCode.create")}
        loading={code.busy}
        disabled={!code.complete}
        onPress={() => void code.submit()}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
  link: { ...textStyles.callout, color: colors.accent },
  boxes: { gap: space.sm },
  error: { ...textStyles.footnote, color: colors.danger },
});
