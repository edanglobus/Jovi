// Pieces of the delete screen (B324): what is erased or blocks, work not sent yet, the code.
import {
  Button,
  CodeBoxes,
  colors,
  FormNote,
  Icon,
  radius,
  space,
  TextLink,
  textStyles,
} from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { DeleteAccountView } from "../delete-account";

/** The soft card with a line each: a check for what will happen, a warning for what blocks. */
export function DeleteLines({ lines, isWarning }: { lines: string[]; isWarning: boolean }) {
  if (lines.length === 0) return null;
  return (
    <View style={styles.card}>
      {lines.map((line) => (
        <View key={line} style={styles.line}>
          {/* In a View: next to a long line a bare icon shrinks. */}
          <View>
            <Icon
              name={isWarning ? "warning" : "check"}
              color={isWarning ? colors.warning : colors.inkMuted}
            />
          </View>
          <Text style={styles.text}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

export function UnsentWork({
  unsent: { lines, keep, drop },
  onKeep,
  onDrop,
}: {
  unsent: NonNullable<DeleteAccountView["unsent"]>;
  onKeep: () => void;
  onDrop: () => void;
}) {
  return (
    <>
      <DeleteLines lines={lines} isWarning />
      <Button onPress={onKeep}>{keep}</Button>
      <Button variant="destructive" onPress={onDrop}>
        {drop}
      </Button>
    </>
  );
}

export function DeleteCode({
  code: { digits, sentTo, resend },
  hasError,
  isBusy,
  onChange,
  onResend,
}: {
  code: NonNullable<DeleteAccountView["code"]>;
  hasError: boolean;
  isBusy: boolean;
  onChange: (typed: string) => void;
  /** Null while a new code may not be asked for (a delete with no answer). */
  onResend: (() => void) | null;
}) {
  return (
    <View style={styles.code}>
      <Text style={styles.text}>{sentTo}</Text>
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
        <TextLink onPress={onResend}>{resend.label}</TextLink>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.soft },
  line: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  text: { ...textStyles.callout, color: colors.ink, flexShrink: 1 },
  code: { gap: space.lg },
});
