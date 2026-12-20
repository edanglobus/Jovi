import { colors, space, textStyles } from "@jovi/ui";
import { Redirect, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { CodeBoxes } from "../../auth";
import { EditScreen } from "../components/EditScreen";
import { useEmailChangeCode } from "../hooks/use-email-change-code";

/** The email change code step (B278, D1), laid out like
 * new-log-in-without-phone-code/log-in-email-code-default.png. */
export function EmailChangeCodeScreen() {
  const router = useRouter();
  const { view, hasDraft, change, confirm, resend } = useEmailChangeCode();
  // Opened with no change in memory (app restarted): start again from Change email.
  if (!hasDraft) return <Redirect href="/change-email" />;
  return (
    <EditScreen
      title={view.title}
      body={
        <>
          {view.body}
          <Text accessibilityRole="link" style={styles.link} onPress={() => router.back()}>
            {view.edit}
          </Text>
        </>
      }
      message={null}
      button={view.button}
      disabled={!view.complete}
      onSubmit={() => void confirm()}
    >
      <View style={styles.boxes}>
        <CodeBoxes
          digits={view.digits}
          onChange={change}
          hasError={view.message !== null}
          editable={!view.button.sending}
          accessibilityLabel={t("me.login.emailCode.label")}
        />
        {view.message ? (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
            {view.message}
          </Text>
        ) : null}
      </View>
      {view.resend.wait ? (
        <Text style={styles.wait}>
          {t("me.login.emailCode.resendIn", { time: view.resend.wait })}
        </Text>
      ) : (
        <Text accessibilityRole="button" style={styles.link} onPress={() => void resend()}>
          {view.resend.label}
        </Text>
      )}
    </EditScreen>
  );
}

const styles = StyleSheet.create({
  boxes: { gap: space.sm },
  error: { ...textStyles.footnote, color: colors.danger },
  wait: { ...textStyles.callout, color: colors.inkMuted },
  link: { ...textStyles.callout, color: colors.accent },
});
