import { Button, FieldCard, FormNote, Input, TextLink } from "@jovi/ui";
import { useRouter } from "expo-router";
import { type ComponentRef, useRef } from "react";
import { StyleSheet, type TextInput, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { AuthScreen } from "../components/AuthScreen";
import { PasswordField } from "../components/form-parts";
import { authSizes } from "../components/sizes";
import { useLogIn } from "../hooks/use-log-in";

/** Design: design/v4/login/phone-log-in.png and phone-log-in-wrong-password.png (B450, B44) */
export function LogInScreen() {
  const router = useRouter();
  const isNewLook = useIsNewLook();
  const { view, change, submit } = useLogIn();
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, password] = view.fields;
  if (!name || !password) return null;
  // Wrong details: the line sits under the password and still never says which part was wrong.
  const wrong = password.marked && !password.error ? view.message : null;
  const forgot = (
    <TextLink
      role="link"
      style={styles.forgot}
      onPress={() => router.push(view.forgotPassword.href)}
    >
      {view.forgotPassword.label}
    </TextLink>
  );
  const newHere = (
    <View style={styles.newHere}>
      <FormNote>{t("auth.logIn.newHere")}</FormNote>
      <TextLink role="link" onPress={() => router.replace("/create-account")}>
        {t("auth.logIn.createAccount")}
      </TextLink>
    </View>
  );
  return (
    <AuthScreen
      title={view.title}
      subtitle={view.body}
      isLineOld
      footer={
        <>
          {view.message && !wrong ? <FormNote tone="error">{view.message}</FormNote> : null}

          {isNewLook ? newHere : null}
          <Button
            loading={view.button.sending}
            loadingLabel={t("working.checking")}
            onPress={() => void submit()}
          >
            {view.button.label}
          </Button>
          {isNewLook ? null : newHere}
        </>
      }
    >
      <FieldCard>
        <Input
          label={name.label}
          value={name.value}
          onChangeText={(value) => change("name", value)}
          error={name.error ?? undefined}
          ltr
          keyboardType="email-address"
          textContentType="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordField.current?.focus()}
        />
        <PasswordField
          ref={passwordField}
          sending={view.button.sending}
          label={password.label}
          value={password.value}
          onChangeText={(value) => change("password", value)}
          error={password.error ?? wrong ?? undefined}
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          {...(!isNewLook && { labelEnd: forgot })}
        />
      </FieldCard>
      {/* A row of a card has no room beside its name. */}
      {isNewLook ? <View style={styles.beside}>{forgot}</View> : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  beside: { paddingHorizontal: authSizes.beside },
  forgot: { alignSelf: "flex-start" },
  newHere: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: authSizes.wordGap,
  },
});
