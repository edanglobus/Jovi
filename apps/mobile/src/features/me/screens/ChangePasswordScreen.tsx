import { FieldCard, FormNote } from "@jovi/ui";
import { AccountEditPage } from "../components/AccountEditPage";
import { EditPassword } from "../components/EditField";
import { useChangePassword } from "../hooks/use-change-password";

/** Change password (B278). */
export function ChangePasswordScreen() {
  const { view, change, submit } = useChangePassword();
  const [current, next] = view.fields;
  const { sending } = view.button;
  return (
    <AccountEditPage view={view} onSubmit={submit}>
      <FieldCard>
        <EditPassword
          field={current}
          onType={change}
          sending={sending}
          autoFocus
          returnKeyType="next"
        />
        <EditPassword
          field={next}
          onType={change}
          sending={sending}
          textContentType="newPassword"
          autoComplete="new-password"
          onSubmitEditing={() => void submit()}
        />
      </FieldCard>
      <FormNote>{view.notice}</FormNote>
    </AccountEditPage>
  );
}
