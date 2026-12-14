import type { PhoneE164 } from "@jovi/shared";
import { Button, colors, space, textStyles } from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeBoxes } from "../components/CodeBoxes";
import { useSmsCode } from "../hooks/use-sms-code";
import { codeDigits, formatUsPhone, toUsPhone } from "../login";

/** Design: onboarding-and-login-sms-code-default.png */
export function SmsCodeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; sentAt?: string }>();
  const phone = toUsPhone(params.phone ?? "");
  const sentAt = new Date(params.sentAt ?? "");
  // Opened without a number (a stale link): start again from Phone number.
  if (!phone || Number.isNaN(sentAt.getTime())) {
    router.replace("/phone");
    return null;
  }
  return <SmsCode phone={phone} sentAt={sentAt} onEdit={() => router.back()} />;
}

function SmsCode({
  phone,
  sentAt,
  onEdit,
}: {
  phone: PhoneE164;
  sentAt: Date;
  onEdit: () => void;
}) {
  const code = useSmsCode(phone, sentAt);
  return (
    <AuthScreen>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("auth.code.title")}
        </Text>
        <Text style={styles.body}>
          {t("auth.code.sentTo", { phone: formatUsPhone(phone) })}
          {" · "}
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
          editable={!code.verifying}
          accessibilityLabel={t("auth.code.label")}
        />
        {code.error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {code.error}
          </Text>
        ) : null}
      </View>
      {code.wait ? (
        <Text style={styles.body}>{t("auth.code.resendIn", { time: code.wait })}</Text>
      ) : (
        <Text accessibilityRole="button" style={styles.link} onPress={() => void code.resend()}>
          {t("auth.code.resend")}
        </Text>
      )}
      <Button
        variant="accent"
        label={t("auth.code.verify")}
        loading={code.verifying}
        disabled={!codeDigits(code.digits).complete}
        onPress={() => void code.verify()}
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
