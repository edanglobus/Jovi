import type { SignUpDetails } from "@jovi/shared";
import { Button, FormNote, TextLink } from "@jovi/ui";
import { Redirect, useRouter } from "expo-router";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { CodeStep } from "../components/form-parts";
import { emailLoginDraft } from "../email-login-draft";
import { useEmailCode } from "../hooks/use-email-code";

/** Design: design/v4/login/web-create-account-code.png on the phone (B450, B132) */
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
    <AuthScreen
      title={t("auth.emailCode.title")}
      subtitle={t("auth.emailCode.sentTo", { email: details.email })}
      subtitleEnd={
        <TextLink role="link" onPress={onEdit}>
          {t("auth.code.edit")}
        </TextLink>
      }
      footer={
        <>
          {code.error && !code.isCodeWrong ? <FormNote tone="error">{code.error}</FormNote> : null}
          <Button
            loading={code.busy}
            loadingLabel={t("working.checking")}
            disabled={!code.complete}
            onPress={() => void code.submit()}
          >
            {t("auth.emailCode.create")}
          </Button>
        </>
      }
    >
      <CodeStep
        digits={code.digits}
        onChange={(typed) => void code.change(typed)}
        error={code.isCodeWrong ? code.error : null}
        busy={code.busy}
        resendIn={code.wait ? t("auth.emailCode.resendIn", { time: code.wait }) : null}
        onResend={() => void code.resend()}
      />
    </AuthScreen>
  );
}
