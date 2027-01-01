import { Button, FieldCard, FormNote } from "@jovi/ui";
import { Redirect } from "expo-router";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeStep, PasswordField } from "../components/form-parts";
import { emailLoginDraft } from "../email-login-draft";
import { useNewPassword } from "../hooks/use-new-password";

/** Design: design/v4/login/web-reset-password-code.png on the phone (B450, B132) */
export function NewPasswordScreen() {
  const draft = emailLoginDraft.read("reset");
  // Opened with no reset in memory (app restarted): start again from Forgot password.
  if (!draft) return <Redirect href="/forgot-password" />;
  return <NewPassword name={draft.name} sentAt={draft.sentAt} />;
}

function NewPassword({ name, sentAt }: { name: string; sentAt: Date }) {
  const reset = useNewPassword(name, sentAt);
  return (
    <AuthScreen
      title={t("auth.newPassword.title")}
      subtitle={t("auth.newPassword.body")}
      footer={
        <>
          {reset.error ? <FormNote tone="error">{reset.error}</FormNote> : null}
          <Button
            loading={reset.busy}
            loadingLabel={t("working.saving")}
            disabled={!reset.complete}
            onPress={() => void reset.submit()}
          >
            {t("auth.newPassword.save")}
          </Button>
        </>
      }
    >
      <CodeStep
        digits={reset.digits}
        onChange={reset.change}
        error={reset.codeError}
        busy={reset.busy}
        resendIn={reset.wait ? t("auth.emailCode.resendIn", { time: reset.wait }) : null}
        onResend={() => void reset.resend()}
      />
      <FieldCard>
        <PasswordField
          sending={reset.busy}
          label={t("auth.newPassword.label")}
          hint={t("auth.newPassword.helper")}
          value={reset.password}
          onChangeText={reset.changePassword}
          error={reset.passwordError ?? undefined}
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="go"
          onSubmitEditing={() => void reset.submit()}
        />
      </FieldCard>
    </AuthScreen>
  );
}
