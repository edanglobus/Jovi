import { Button, colors, FormNote, Icon, Input, radius, space, textStyles } from "@jovi/ui";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { DeleteCode, DeleteLines, UnsentWork } from "../components/DeleteAccountParts";
import { useDeleteAccount } from "../hooks/use-delete-account";

/** Design: v4/v0-release/phone-delete-account.png (B324). The code step has no picture: it is the
 * approved email code step in the same sheet. */
export function DeleteAccountScreen() {
  const { flow, view } = useDeleteAccount();
  const isBusy = view.button?.busy === true;
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.icon}>
            <Icon name="x" color={colors.danger} />
          </View>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.title}>
              {view.title}
            </Text>
            {view.body ? <Text style={styles.body}>{view.body}</Text> : null}
          </View>
          {view.isLoading ? (
            <ActivityIndicator accessibilityLabel={t("me.delete.loading")} color={colors.ink} />
          ) : null}
          <DeleteLines lines={view.lines} isWarning={view.blocked} />
          {view.unsent ? (
            <UnsentWork
              unsent={view.unsent}
              onKeep={flow.keep}
              onDrop={() => void flow.dropThem()}
            />
          ) : null}
          {view.field ? (
            <Input
              label={view.field.label}
              hint={view.hint ?? undefined}
              placeholder={t("me.delete.word")}
              value={view.field.value}
              onChangeText={flow.typeWord}
              autoCapitalize="characters"
              autoCorrect={false}
              disabled={isBusy}
            />
          ) : null}
          {view.code ? (
            <DeleteCode
              code={view.code}
              hasError={view.message !== null}
              isBusy={isBusy}
              onChange={flow.typeCode}
              onResend={view.canResend ? () => void flow.resend() : null}
            />
          ) : null}
          {view.message ? <FormNote tone="error">{view.message}</FormNote> : null}
          {view.button ? (
            <Button
              variant="destructive"
              loading={isBusy}
              disabled={view.button.disabled}
              onPress={() => void flow.press()}
            >
              {view.button.label}
            </Button>
          ) : null}
          {view.tryAgain ? (
            <Button onPress={() => void flow.tryAgain()}>{view.tryAgain}</Button>
          ) : null}
          {view.logOut ? <Button onPress={() => void flow.logOut()}>{view.logOut}</Button> : null}
          {view.canClose && !view.unsent ? (
            <Button variant="secondary" onPress={flow.keep}>
              {t("me.delete.cancel")}
            </Button>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { gap: space.lg, padding: space.xl },
  icon: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.dangerSoft,
  },
  copy: { gap: space.sm },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.body, color: colors.inkMuted },
});
