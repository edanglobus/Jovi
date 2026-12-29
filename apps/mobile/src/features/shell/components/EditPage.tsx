// The frame of a page that edits one thing (B476, from phone-tech-share.png; B354): the way back, a title,
// the fields, and Save at the bottom, over the keyboard.
import { tokens } from "@jovi/shared";
import { Button, FormNote, NewGroups, TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";

type Props = {
  back: { label: string; onPress: () => void };
  title: string;
  /** One line under the title. */
  why?: string;
  /** How far a flow of a few steps is (setup). */
  steps?: { label: string; value: number; max: number };
  /** A save that did not work. */
  problem?: string | null;
  /** None: there is nothing to save here. */
  save?: { label: string; isSaving: boolean; disabled?: boolean; onPress: () => void };
  children: ReactNode;
};

export function EditPage({ back, title, why, steps, problem, save, children }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <NewGroups isOn={useIsNewLook()}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // The home bar's room under Save is under the keyboard then.
        keyboardVerticalOffset={-bottom}
      >
        <TabPage
          title={title}
          {...(why && { subtitle: why })}
          {...(steps && { steps })}
          back={back}
          topInset={top}
        >
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {save ? (
            <View style={[styles.save, { paddingBottom: bottom + tokens.space[4] }]}>
              {problem ? <FormNote tone="error">{problem}</FormNote> : null}
              <Button
                loading={save.isSaving}
                loadingLabel={t("working.saving")}
                disabled={save.disabled}
                onPress={save.onPress}
              >
                {save.label}
              </Button>
            </View>
          ) : null}
        </TabPage>
      </KeyboardAvoidingView>
    </NewGroups>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  save: { gap: tokens.space[2] },
  content: { gap: tokens.space[4], paddingBottom: tokens.space[4] },
});
