import { LegacyButton as Button, colors, space, TextField, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { usePhoneNumber } from "../hooks/use-phone-number";

/** Design: onboarding-and-login-phone-number-default.png */
export function PhoneNumberScreen() {
  const phone = usePhoneNumber();
  return (
    <AuthScreen>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("auth.phone.title")}
        </Text>
        <Text style={styles.body}>{t("auth.phone.body")}</Text>
      </View>
      <TextField
        label={t("auth.phone.label")}
        prefix="+1"
        ltr
        value={phone.typed}
        onChangeText={phone.change}
        error={phone.error}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        autoFocus
        returnKeyType="send"
        onSubmitEditing={() => void phone.submit()}
      />
      <Button
        variant="accent"
        label={t("auth.phone.send")}
        loading={phone.sending}
        onPress={() => void phone.submit()}
      />
      <Text style={styles.note}>{t("auth.phone.rates")}</Text>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
  note: { ...textStyles.footnote, color: colors.inkMuted },
});
