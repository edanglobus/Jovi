import { LegacyButton as Button, colors, space, TextField, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { useForgotPassword } from "../hooks/use-forgot-password";

/** Design: new-log-in-without-phone-code/log-in-forgot-password-default.png (B132). Reached from
 * Log in (B44). */
export function ForgotPasswordScreen() {
  const forgot = useForgotPassword();
  return (
    <AuthScreen>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("auth.forgot.title")}
        </Text>
        <Text style={styles.body}>{t("auth.forgot.body")}</Text>
      </View>
      <TextField
        label={t("auth.forgot.name")}
        ltr
        value={forgot.name}
        onChangeText={forgot.change}
        error={forgot.error}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="send"
        onSubmitEditing={() => void forgot.submit()}
      />
      <Button
        variant="accent"
        label={t("auth.forgot.send")}
        loading={forgot.sending}
        onPress={() => void forgot.submit()}
      />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
});
