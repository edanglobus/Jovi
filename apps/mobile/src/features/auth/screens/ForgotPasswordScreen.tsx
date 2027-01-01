import { Button, FieldCard, Input } from "@jovi/ui";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { useForgotPassword } from "../hooks/use-forgot-password";

/** Design: design/v4/login/web-reset-password.png on the phone (B450, B132). Reached from
 * Log in (B44). */
export function ForgotPasswordScreen() {
  const forgot = useForgotPassword();
  return (
    <AuthScreen
      title={t("auth.forgot.title")}
      subtitle={t("auth.forgot.body")}
      footer={
        <Button
          loading={forgot.sending}
          loadingLabel={t("working.sending")}
          onPress={() => void forgot.submit()}
        >
          {t("auth.forgot.send")}
        </Button>
      }
    >
      <FieldCard>
        <Input
          label={t("auth.forgot.name")}
          value={forgot.name}
          onChangeText={forgot.change}
          error={forgot.error ?? undefined}
          ltr
          keyboardType="email-address"
          textContentType="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="send"
          onSubmitEditing={() => void forgot.submit()}
        />
      </FieldCard>
    </AuthScreen>
  );
}
