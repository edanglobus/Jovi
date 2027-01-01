import { typedPhone } from "@jovi/shared";
import { Button, FormNote, TextField } from "@jovi/ui";
import { t } from "../../../i18n";
import { AuthScreen } from "../components/AuthScreen";
import { usePhoneNumber } from "../hooks/use-phone-number";

/** Design: onboarding-and-login-phone-number-default.png */
export function PhoneNumberScreen() {
  const phone = usePhoneNumber();
  return (
    <AuthScreen
      title={t("auth.phone.title")}
      subtitle={t("auth.phone.body")}
      footer={
        <Button
          loading={phone.sending}
          loadingLabel={t("working.sending")}
          onPress={() => void phone.submit()}
        >
          {t("auth.phone.send")}
        </Button>
      }
    >
      <TextField
        label={t("auth.phone.label")}
        prefix="+1"
        ltr
        value={phone.typed}
        onChangeText={(text) => phone.change(typedPhone(text))}
        error={phone.error}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        autoFocus
        returnKeyType="send"
        onSubmitEditing={() => void phone.submit()}
      />
      <FormNote>{t("auth.phone.rates")}</FormNote>
    </AuthScreen>
  );
}
