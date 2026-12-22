import { LegacyButton as Button, colors, space, TextField, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AuthScreen } from "../components/AuthScreen";
import { useLogIn } from "../hooks/use-log-in";

/** Design: new-log-in-without-phone-code/log-in-log-in-default.png (L.2); wrong details from
 * onboarding-and-login-email-or-username-wrong-password.png without its SMS-era box (B44). */
export function LogInScreen() {
  const router = useRouter();
  const { view, change, submit } = useLogIn();
  const [name, password] = view.fields;
  if (!name || !password) return null;
  return (
    <AuthScreen>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {view.title}
        </Text>
        <Text style={styles.body}>{view.body}</Text>
      </View>
      <TextField
        label={name.label}
        ltr
        value={name.value}
        onChangeText={(value) => change("name", value)}
        error={name.error}
        invalid={name.marked}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="next"
      />
      <View style={styles.passwordBlock}>
        <TextField
          label={password.label}
          ltr
          value={password.value}
          onChangeText={(value) => change("password", value)}
          error={password.error}
          invalid={password.marked}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {view.message ? (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
            {view.message}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(view.forgotPassword.href)}
          style={styles.forgot}
        >
          <Text style={styles.link}>{view.forgotPassword.label}</Text>
        </Pressable>
      </View>
      <Button
        variant="accent"
        label={view.button.label}
        loading={view.button.sending}
        onPress={() => void submit()}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  copy: { gap: space.sm },
  title: { ...textStyles.largeTitle, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
  passwordBlock: { gap: space.lg },
  error: { ...textStyles.footnote, color: colors.danger },
  // 44 pt tap target (ui-and-design.md).
  forgot: { alignSelf: "flex-end", minHeight: 44, justifyContent: "center" },
  link: { ...textStyles.body, color: colors.accent },
});
