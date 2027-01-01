import { FieldCard } from "@jovi/ui";
import { AccountEditPage } from "../components/AccountEditPage";
import { EditField, EditPassword } from "../components/EditField";
import { useChangeEmail } from "../hooks/use-change-email";

/** Change email (B278): a code, not a link (D1), and no pending-email notice (D2). */
export function ChangeEmailScreen() {
  const { view, change, submit } = useChangeEmail();
  const [email, password] = view.fields;
  return (
    <AccountEditPage view={view} onSubmit={submit}>
      <FieldCard>
        <EditField
          field={email}
          onType={change}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
        />
        <EditPassword
          field={password}
          onType={change}
          sending={view.button.sending}
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
        />
      </FieldCard>
    </AccountEditPage>
  );
}
