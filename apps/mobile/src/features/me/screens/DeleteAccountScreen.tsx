import { tokens } from "@jovi/shared";
import { Button, FormNote, Input, NewGroups, themed, useColors } from "@jovi/ui";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { DeleteLines, UnsentWork } from "../components/DeleteAccountParts";
import { EmailedCode } from "../components/EmailedCode";
import { useDeleteAccount } from "../hooks/use-delete-account";

/** Design: v4/v0-release/phone-delete-account.png (B324). The code step has no picture: it is the
 * approved email code step in the same sheet. */
export function DeleteAccountScreen() {
  const colors = useColors();
  const styles = useStyles();
  const ground = [styles.screen, useIsNewLook() && styles.ground];
  const { flow, view } = useDeleteAccount();
  const isBusy = view.button?.busy === true;
  return (
    <NewGroups isOn={useIsNewLook()}>
      <SafeAreaView style={ground}>
        <KeyboardAvoidingView
          style={ground}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Words title={view.title} body={view.body} />
            {view.isLoading ? (
              <ActivityIndicator
                accessibilityLabel={t("me.delete.loading")}
                color={colors.text.primary}
              />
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
              <EmailedCode
                {...view.code}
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
    </NewGroups>
  );
}

function Words({ title, body }: { title: string; body?: string | null }) {
  const styles = useStyles();
  return (
    <View style={styles.copy}>
      <Text accessibilityRole="header" style={[styles.title, useIsNewLook() && styles.largeTitle]}>
        {title}
      </Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg.surface },
  ground: { backgroundColor: colors.bg.page },
  largeTitle: tokens.text.largeTitle,
  content: { gap: tokens.space[4], padding: tokens.space[5] },
  copy: { gap: tokens.space[2] },
  title: { ...tokens.text.heading2, color: colors.text.primary },
  body: { ...tokens.text.body, color: colors.text.secondary },
}));
