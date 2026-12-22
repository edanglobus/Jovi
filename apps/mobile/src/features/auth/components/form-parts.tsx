// Small pieces the login forms share (B450).
import { CodeBoxes, FormNote, PasswordInput, type PasswordInputProps, TextLink } from "@jovi/ui";
import { View } from "react-native";
import { t } from "../../../i18n";
import { authSizes } from "./sizes";

export function PasswordField(props: Omit<PasswordInputProps, "showLabel" | "hideLabel">) {
  return (
    <PasswordInput
      {...props}
      showLabel={t("auth.password.show")}
      hideLabel={t("auth.password.hide")}
    />
  );
}

/** The code with its line, then "resend in 0:24" or the resend button. */
export function CodeStep({
  digits,
  onChange,
  error,
  busy,
  resendIn,
  onResend,
}: {
  digits: string;
  onChange: (typed: string) => void;
  /** The code's own line; the boxes turn red with it. */
  error: string | null;
  busy: boolean;
  /** "Resend in 0:24", null when a new code can be asked. */
  resendIn: string | null;
  onResend: () => void;
}) {
  return (
    <View style={{ gap: authSizes.codeGap }}>
      <CodeBoxes
        digits={digits}
        onChange={onChange}
        hasError={error !== null}
        editable={!busy}
        accessibilityLabel={t("auth.code.label")}
      />
      {error ? <FormNote tone="error">{error}</FormNote> : null}
      {resendIn ? (
        <FormNote>{resendIn}</FormNote>
      ) : (
        <TextLink onPress={onResend} style={{ alignSelf: "flex-start" }}>
          {t("auth.code.resend")}
        </TextLink>
      )}
    </View>
  );
}
