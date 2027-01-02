// The emailed code of a new email and of Delete account (B354): where it went, the boxes, and a new code.
import { tokens } from "@jovi/shared";
import { CodeBoxes, FormNote, RowButton, TextLink, themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";

type Props = {
  digits: string;
  sentTo: string;
  hasError: boolean;
  isBusy: boolean;
  onChange: (typed: string) => void;
  resend: { label: string; wait: string | null };
  /** Null while a new code may not be asked for (a delete with no answer). */
  onResend: (() => void) | null;
  /** The email was wrong: back to change it. */
  edit?: { label: string; onPress: () => void };
};

export function EmailedCode(props: Props) {
  const styles = useStyles();
  const { digits, sentTo, hasError, isBusy, onChange, resend, onResend, edit } = props;
  return (
    <View style={styles.step}>
      <View style={styles.sent}>
        <Text style={styles.text}>{sentTo}</Text>
        {edit ? <RowButton onPress={edit.onPress}>{edit.label}</RowButton> : null}
      </View>
      <CodeBoxes
        digits={digits}
        onChange={onChange}
        hasError={hasError}
        editable={!isBusy}
        accessibilityLabel={t("me.login.emailCode.label")}
      />
      {onResend === null ? null : resend.wait ? (
        <FormNote>{t("me.login.emailCode.resendIn", { time: resend.wait })}</FormNote>
      ) : (
        <TextLink style={styles.resend} onPress={onResend}>
          {resend.label}
        </TextLink>
      )}
    </View>
  );
}

const useStyles = themed((colors) => ({
  step: { gap: tokens.space[4] },
  sent: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: tokens.space[2] },
  text: { ...tokens.text.body, color: colors.text.primary, flexShrink: 1 },
  resend: { alignSelf: "flex-start" },
}));
