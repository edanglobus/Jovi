// A small sheet over the screen: a title, a line and what is in it. As tall as its content, and it
// scrolls when that is a lot. A route that opens as a sheet is a SheetPage instead.
import { tokens } from "@jovi/shared";
import { FormNote, TextLink, themed } from "@jovi/ui";
import type { ReactElement, ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  title: string;
  line?: string | null | undefined;
  /** Blue words across from the title. */
  action?: { label: string; onPress: () => void } | undefined;
  /** What a screen reader says for the space above the sheet, which closes it. */
  closeLabel: string;
  /** Left out: it shows as long as it is drawn. */
  isOpen?: boolean;
  /** Something is on its way: the space above and back wait for it. */
  isBusy?: boolean;
  onClose: () => void;
  /** iPhone only: the sheet has gone, so the next one can open. */
  onDismiss?: (() => void) | undefined;
  /** Stays under the content while it scrolls. */
  footer?: ReactElement | undefined;
  children?: ReactNode;
};

export function BottomSheet({
  title,
  line,
  action,
  closeLabel,
  isOpen = true,
  isBusy = false,
  onClose,
  onDismiss,
  footer,
  children,
}: Props) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const room = { paddingBottom: bottom + tokens.space[4] };
  const close = () => {
    if (!isBusy) onClose();
  };
  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={close}
      {...(onDismiss && { onDismiss })}
    >
      <Pressable
        role="button"
        aria-label={closeLabel}
        aria-disabled={isBusy}
        disabled={isBusy}
        style={styles.shade}
        onPress={close}
      />
      <View style={styles.sheet}>
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[styles.content, footer ? null : room]}
        >
          <View style={styles.words}>
            <View style={styles.head}>
              <Text role="heading" style={styles.title}>
                {title}
              </Text>
              {action ? <TextLink onPress={action.onPress}>{action.label}</TextLink> : null}
            </View>
            {line ? <FormNote>{line}</FormNote> : null}
          </View>
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, room]}>{footer}</View> : null}
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "90%",
    borderTopStartRadius: tokens.radius.phoneCard,
    borderTopEndRadius: tokens.radius.phoneCard,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: tokens.space[4], padding: tokens.space[4], paddingTop: tokens.space[6] },
  words: { gap: tokens.space[1] },
  // Wraps with large text: the action goes under the title.
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: tokens.space[4],
  },
  title: { ...tokens.text.heading2, color: colors.text.primary, flexGrow: 1, flexShrink: 1 },
  footer: { gap: tokens.space[2], paddingHorizontal: tokens.space[4], paddingTop: tokens.space[3] },
}));
