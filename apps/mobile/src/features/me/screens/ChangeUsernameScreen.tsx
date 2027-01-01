import { FieldCard } from "@jovi/ui";
import { AccountEditPage } from "../components/AccountEditPage";
import { EditField, EditPassword } from "../components/EditField";
import { useChangeUsername } from "../hooks/use-change-username";

/** Change username (B278), with the password field of Change email (D3) and no live "Available" (D4). */
export function ChangeUsernameScreen() {
  const { view, change, submit } = useChangeUsername();
  const [username, password] = view.fields;
  return (
    <AccountEditPage view={view} onSubmit={submit}>
      <FieldCard>
        <EditField
          field={username}
          onType={change}
          textContentType="username"
          autoComplete="username-new"
          maxLength={30}
        />
        <EditPassword
          field={password}
          onType={change}
          sending={view.button.sending}
          onSubmitEditing={() => void submit()}
        />
      </FieldCard>
    </AccountEditPage>
  );
}
