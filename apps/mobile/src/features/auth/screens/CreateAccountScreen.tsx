import { Button, FormNote, Input, PhoneInput } from "@jovi/ui";
import { countryWords, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AuthScreen } from "../components/AuthScreen";
import { PasswordField } from "../components/form-parts";
import { LegalLinks } from "../components/LegalLinks";
import { useCreateAccount } from "../hooks/use-create-account";

/** Design: design/v4/login/web-create-account.png on the phone (B450, B132) */
export function CreateAccountScreen() {
  const account = useCreateAccount();
  const isNewLook = useIsNewLook();
  return (
    <AuthScreen title={t("auth.signUp.title")} subtitle={t("auth.signUp.body")} isLineOld>
      <Input
        label={t("auth.signUp.name")}
        value={account.form.name}
        onChangeText={account.change("name")}
        error={account.errors.name}
        textContentType="name"
        autoComplete="name"
        autoFocus
      />
      <Input
        label={t("auth.signUp.email")}
        {...(isNewLook && { hint: t("auth.signUp.emailHint") })}
        value={account.form.email}
        onChangeText={account.change("email")}
        error={account.errors.email}
        ltr
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <PhoneInput
        label={t("auth.signUp.phone")}
        countries={countryWords}
        hint={t("auth.signUp.phoneHelper")}
        value={account.form.phone}
        onChangeText={account.change("phone")}
        error={account.errors.phone}
        textContentType="telephoneNumber"
        autoComplete="tel"
      />
      <PasswordField
        sending={account.sending}
        label={t("auth.signUp.password")}
        hint={t("auth.signUp.passwordHelper")}
        value={account.form.password}
        onChangeText={account.change("password")}
        error={account.errors.password}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="send"
        onSubmitEditing={() => void account.submit()}
      />
      {account.error ? <FormNote tone="error">{account.error}</FormNote> : null}
      <Button
        loading={account.sending}
        loadingLabel={t("working.sending")}
        onPress={() => void account.submit()}
      >
        {t("auth.signUp.send")}
      </Button>
      <LegalLinks />
    </AuthScreen>
  );
}
