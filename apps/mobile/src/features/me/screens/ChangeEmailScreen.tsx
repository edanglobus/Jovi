import { TextField } from "@jovi/ui";
import { EditScreen } from "../components/EditScreen";
import { useChangeEmail } from "../hooks/use-change-email";

/** Design: new-edit-job-and-login-edits/account-change-email-default.png (L.3, B278): a code,
 * not a link (D1), and no pending-email notice (D2). */
export function ChangeEmailScreen() {
  const { view, change, submit } = useChangeEmail();
  const [email, password] = view.fields;
  if (!email || !password) return null;
  return (
    <EditScreen
      title={view.title}
      body={view.body}
      message={view.message}
      button={view.button}
      onSubmit={() => void submit()}
    >
      <TextField
        label={email.label}
        ltr
        value={email.value}
        onChangeText={(value) => change("email", value)}
        error={email.error}
        invalid={email.marked}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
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
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
      />
    </EditScreen>
  );
}
