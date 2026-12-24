import { Redirect, router } from "expo-router";
import { AccountEditPage } from "../components/AccountEditPage";
import { EmailedCode } from "../components/EmailedCode";
import { useEmailChangeCode } from "../hooks/use-email-change-code";

/** The email change code step (B278, D1). */
export function EmailChangeCodeScreen() {
  const { view, hasDraft, change, confirm, resend } = useEmailChangeCode();
  // Opened with no change in memory (app restarted): start again from Change email.
  if (!hasDraft) return <Redirect href="/change-email" />;
  const { title, message, button } = view;
  return (
    <AccountEditPage view={{ title, message, button }} disabled={!view.complete} onSubmit={confirm}>
      <EmailedCode
        digits={view.digits}
        sentTo={view.body}
        edit={{ label: view.edit, onPress: () => router.back() }}
        hasError={message !== null}
        isBusy={button.sending}
        onChange={change}
        resend={view.resend}
        onResend={() => void resend()}
      />
    </AccountEditPage>
  );
}
