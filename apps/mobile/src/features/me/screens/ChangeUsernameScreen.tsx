import { TextField } from "@jovi/ui";
import { EditScreen } from "../components/EditScreen";
import { useChangeUsername } from "../hooks/use-change-username";

/** Design: new-edit-job-and-login-edits/account-change-username-default.png (L.2, B278), with
 * the password field of Change email (D3) and no live "Available" (D4). */
export function ChangeUsernameScreen() {
  const { view, change, submit } = useChangeUsername();
  const [username, password] = view.fields;
  if (!username || !password) return null;
  return (
    <EditScreen
      title={view.title}
      body={view.body}
      message={view.message}
      button={view.button}
      onSubmit={() => void submit()}
    >
      <TextField
        label={username.label}
        ltr
        value={username.value}
        onChangeText={(value) => change("username", value)}
        helper={username.hint ?? undefined}
        error={username.error}
        invalid={username.marked}
        textContentType="username"
        autoComplete="username-new"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        maxLength={30}
        returnKeyType="next"
      />
      <TextField
        label={password.label}
        ltr
        value={password.value}
        onChangeText={(value) => change("password", value)}
        helper={password.hint ?? undefined}
        error={password.error}
        invalid={password.marked}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
    </EditScreen>
  );
}
