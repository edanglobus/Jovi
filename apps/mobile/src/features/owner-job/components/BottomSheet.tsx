import { tokens } from "@jovi/shared";
import { FormNote, themed } from "@jovi/ui";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  title: string;
  line: string;
  /** What a screen reader says for the space above the sheet, which closes it. */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
};

/** The frame of both sheets here: as tall as its content, and it scrolls when that is a lot. */
export function BottomSheet({ title, line, closeLabel, onClose, children }: Props) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable role="button" aria-label={closeLabel} style={styles.shade} onPress={onClose} />
      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[4] }]}
        >
          <View style={styles.words}>
            <Text role="heading" style={styles.title}>
              {title}
            </Text>
            <FormNote>{line}</FormNote>
          </View>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: tokens.radius.phoneCard,
    borderTopEndRadius: tokens.radius.phoneCard,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
  },
  content: { gap: tokens.space[4], padding: tokens.space[4], paddingTop: tokens.space[6] },
  words: { gap: tokens.space[1] },
  title: { ...tokens.text.heading2, color: colors.text.primary },
}));
