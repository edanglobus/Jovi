// The frame of a page that edits one thing (B476, from phone-tech-share.png; B354): the way back, a title,
// the fields, and Save at the bottom, over the keyboard.
import { tokens } from "@jovi/shared";
import { Button, FormNote, FormScroll, NewGroups, TabPage, useColors } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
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
  const ground = { backgroundColor: useColors().bg.page };
  return (
    <NewGroups isOn={useIsNewLook()}>
      <TabPage
        title={title}
        {...(why && { subtitle: why })}
        {...(steps && { steps })}
        back={back}
        topInset={top}
      >
        <FormScroll
          style={styles.fill}
          contentContainerStyle={styles.content}
          bottomInset={bottom}
          footer={
            save ? (
              <View style={[styles.save, { paddingBottom: bottom + tokens.space[4] }, ground]}>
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
            ) : undefined
          }
        >
          <View style={styles.parts}>{children}</View>
        </FormScroll>
      </TabPage>
    </NewGroups>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  save: { gap: tokens.space[2] },
  parts: { gap: tokens.space[4] },
  content: { paddingBottom: tokens.space[4] },
});
