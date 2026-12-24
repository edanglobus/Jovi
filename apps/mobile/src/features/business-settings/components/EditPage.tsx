// The frame of every edit page under Business settings (B476, from phone-tech-share.png): the way back, a
// title, the fields, and Save at the bottom, over the keyboard.
import { Button, FormNote, space, TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { backToBusiness } from "../hooks/use-edit";

type Props = {
  businessId: string;
  title: string;
  /** One line under the title. */
  why?: string;
  /** A save that did not work. */
  problem?: string | null;
  /** None: there is nothing to save here. */
  save?: { isSaving: boolean; onPress: () => void };
  children: ReactNode;
};

export function EditPage({ businessId, title, why, problem, save, children }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      // The home bar's room under Save is under the keyboard then.
      keyboardVerticalOffset={-bottom}
    >
      <TabPage
        title={title}
        {...(why && { subtitle: why })}
        back={{ label: t("businessSettings.back"), onPress: () => backToBusiness(businessId) }}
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
          <View style={{ gap: space.sm, paddingBottom: bottom + space.lg }}>
            {problem ? <FormNote tone="error">{problem}</FormNote> : null}
            <Button loading={save.isSaving} onPress={save.onPress}>
              {t("businessSettings.edit.save")}
            </Button>
          </View>
        ) : null}
      </TabPage>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: space.lg, paddingBottom: space.lg },
});
