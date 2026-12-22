import { LegacyButton as Button, colors, space, TextField, textStyles } from "@jovi/ui";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { useCreateAccount } from "../hooks/use-create-account";

/** Design: new-log-in-without-phone-code/log-in-create-account-default.png (B132) */
export function CreateAccountScreen() {
  const account = useCreateAccount();
  return (
    <AuthScreen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>
            {t("auth.signUp.title")}
          </Text>
          <Text style={styles.body}>{t("auth.signUp.body")}</Text>
        </View>
        <TextField
          label={t("auth.signUp.name")}
          value={account.form.name}
          onChangeText={account.change("name")}
          error={account.errors.name}
          textContentType="name"
          autoComplete="name"
          autoFocus
        />
        <TextField
          label={t("auth.signUp.email")}
          ltr
          value={account.form.email}
          onChangeText={account.change("email")}
          error={account.errors.email}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TextField
          label={t("auth.signUp.phone")}
          helper={t("auth.signUp.phoneHelper")}
          prefix="+1"
          ltr
          value={account.form.phone}
          onChangeText={account.change("phone")}
          error={account.errors.phone}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
        />
        <TextField
          label={t("auth.signUp.password")}
          helper={t("auth.signUp.passwordHelper")}
          ltr
          value={account.form.password}
          onChangeText={account.change("password")}
          error={account.errors.password}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={() => void account.submit()}
        />
        {account.error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {account.error}
          </Text>
        ) : null}
        <Button
          variant="accent"
          label={t("auth.signUp.send")}
          loading={account.sending}
          onPress={() => void account.submit()}
        />
      </ScrollView>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, paddingBottom: space.xxl },
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
  error: { ...textStyles.footnote, color: colors.danger },
});
