import { Notice, TextField } from "@jovi/ui";
import { EditScreen } from "../components/EditScreen";
import { useChangePassword } from "../hooks/use-change-password";

/** Design: new-edit-job-and-login-edits/account-change-password-default.png (L.1, B278) */
export function ChangePasswordScreen() {
  const { view, change, submit } = useChangePassword();
  const [current, next] = view.fields;
  if (!current || !next) return null;
  return (
    <EditScreen
      title={view.title}
      body={view.body}
      message={view.message}
      button={view.button}
      onSubmit={() => void submit()}
    >
      <TextField
        label={current.label}
        ltr
        value={current.value}
        onChangeText={(value) => change("current", value)}
        error={current.error}
        invalid={current.marked}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="next"
      />
      <TextField
        label={next.label}
        ltr
        value={next.value}
        onChangeText={(value) => change("new", value)}
        helper={next.hint ?? undefined}
        error={next.error}
        invalid={next.marked}
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Notice tone="warning" body={view.notice} />
    </EditScreen>
  );
}
