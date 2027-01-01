import { codeDigits, formatUsPhone, type PhoneE164, toUsPhone } from "@jovi/shared";
import { Button, TextLink } from "@jovi/ui";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeStep } from "../components/form-parts";
import { useSmsCode } from "../hooks/use-sms-code";

/** Design: onboarding-and-login-sms-code-default.png */
export function SmsCodeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; sentAt?: string }>();
  const phone = toUsPhone(params.phone ?? "");
  const sentAt = new Date(params.sentAt ?? "");
  // Opened without a number (a stale link): start again from Phone number.
  if (!phone || Number.isNaN(sentAt.getTime())) return <Redirect href="/phone" />;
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
    <AuthScreen
      title={t("auth.code.title")}
      subtitle={t("auth.code.sentTo", { phone: formatUsPhone(phone) })}
      subtitleEnd={
        <TextLink role="link" onPress={onEdit}>
          {t("auth.code.edit")}
        </TextLink>
      }
      footer={
        <Button
          loading={code.verifying}
          loadingLabel={t("working.checking")}
          disabled={!codeDigits(code.digits).complete}
          onPress={() => void code.verify()}
        >
          {t("auth.code.verify")}
        </Button>
      }
    >
      <CodeStep
        digits={code.digits}
        onChange={(typed) => void code.change(typed)}
        error={code.error}
        busy={code.verifying}
        resendIn={code.wait ? t("auth.code.resendIn", { time: code.wait }) : null}
        onResend={() => void code.resend()}
      />
    </AuthScreen>
  );
}
