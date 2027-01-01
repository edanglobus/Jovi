import { Button, FieldCard, FormNote, Input, PhoneInput } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { countryWords, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AuthScreen } from "../components/AuthScreen";
import { PasswordField } from "../components/form-parts";
import { LegalLinks } from "../components/LegalLinks";
import { authSizes } from "../components/sizes";
import { useCreateAccount } from "../hooks/use-create-account";

/** Design: design/v4/login/web-create-account.png on the phone (B450, B132) */
export function CreateAccountScreen() {
  const account = useCreateAccount();
  const isNewLook = useIsNewLook();
  const phone = (
    <PhoneInput
      label={t(isNewLook ? "auth.signUp.phoneWhy" : "auth.signUp.phone")}
      countries={countryWords}
      {...(!isNewLook && { hint: t("auth.signUp.phoneHelper") })}
      value={account.form.phone}
      onChangeText={account.change("phone")}
      error={account.errors.phone}
      textContentType="telephoneNumber"
      autoComplete="tel"
    />
  );
  return (
    <AuthScreen
      title={t("auth.signUp.title")}
      subtitle={t("auth.signUp.body")}
      isLineOld
      footer={
        <>
          {account.error ? <FormNote tone="error">{account.error}</FormNote> : null}

          {isNewLook ? <LegalLinks isInside /> : null}
          <Button
            loading={account.sending}
            loadingLabel={t("working.sending")}
            onPress={() => void account.submit()}
          >
            {t("auth.signUp.send")}
          </Button>
          {isNewLook ? null : <LegalLinks />}
        </>
      }
    >
      <FieldCard>
        <Input
          label={t("auth.signUp.name")}
          {...(isNewLook && { placeholder: t("auth.signUp.nameHint") })}
          value={account.form.name}
          onChangeText={account.change("name")}
          error={account.errors.name}
          textContentType="name"
          autoComplete="name"
          autoFocus
        />
        <Input
          label={t("auth.signUp.email")}
          {...(isNewLook && { placeholder: t("auth.signUp.emailExample") })}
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
        {isNewLook ? null : phone}
        <PasswordField
          sending={account.sending}
          label={t(isNewLook ? "auth.signUp.passwordLong" : "auth.signUp.password")}
          {...(!isNewLook && { hint: t("auth.signUp.passwordHelper") })}
          value={account.form.password}
          onChangeText={account.change("password")}
          error={account.errors.password}
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="send"
          onSubmitEditing={() => void account.submit()}
        />
        {isNewLook ? phone : null}
      </FieldCard>
      {isNewLook ? (
        <View style={styles.help}>
          <FormNote>{t("auth.signUp.emailHint")}</FormNote>
        </View>
      ) : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({ help: { paddingHorizontal: authSizes.beside } });
