// Figma "Components · Messages & Overlays" (node 62:842, Type=Confirm): the centered warning
// dialog over a dimmed screen. The screen picks the words and handlers; this draws them.
import type { ReactNode } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SHADE, themed } from "../look";
import { radius, space, textStyles } from "../tokens";
import { LegacyButton as Button } from "./LegacyButton";
import { DimmingPressable } from "./PressArea";

export interface DialogAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export interface DialogProps {
  visible: boolean;
  title: string;
  body: string;
  /** What the person picks before the main button (ChoiceChips), under the body. */
  children?: ReactNode;
  /** A failed try, in red under the body (Settle "Couldn't complete settlement"). */
  failed?: string | null;
  /** The accent button. */
  main: DialogAction;
  /** None when there is nothing to choose. Ghost button, or red text when `danger` (sign out "drop them"). */
  second?: (DialogAction & { danger?: boolean }) | undefined;
  /** Under them, when a third way out is needed ("Stay"): does nothing but close. */
  last?: DialogAction | undefined;
  /** Android back button: the screen's safe choice. */
  onClose: () => void;
  /** Story only: the card without the Modal. */
  inline?: boolean;
}

export function Dialog({ visible, onClose, inline = false, ...card }: DialogProps) {
  const styles = useStyles();
  if (inline) return <Card {...card} />;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.center}>
        <View style={styles.shade} />
        {visible ? <Card {...card} /> : null}
      </View>
    </Modal>
  );
}

function Card({
  title,
  body,
  children,
  failed,
  main,
  second,
  last,
}: Omit<DialogProps, "visible" | "onClose">) {
  const styles = useStyles();
  const blocked = second?.disabled === true || second?.loading === true;
  return (
    <View style={styles.card} accessibilityRole="alert">
      {/* Large text on a small phone: the words scroll, the failure and the buttons stay in sight. */}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.words}>
        <View style={styles.icon}>
          {/* The Figma Icon/alert triangle is not drawn yet (B253 out of scope). */}
          <Text style={styles.iconText}>!</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.body}>{body}</Text>
        {children ? <View style={styles.children}>{children}</View> : null}
      </ScrollView>
      {failed ? <Text style={styles.failed}>{failed}</Text> : null}
      <View style={styles.buttons}>
        <Button
          variant="accent"
          label={main.label}
          loading={main.loading === true}
          disabled={main.disabled === true}
          onPress={main.onPress}
        />
        {second?.danger ? (
          <DimmingPressable
            accessibilityRole="button"
            accessibilityState={{ disabled: blocked }}
            disabled={blocked}
            onPress={second.onPress}
            style={[styles.danger, blocked && styles.off]}
          >
            <Text style={styles.dangerText}>{second.label}</Text>
          </DimmingPressable>
        ) : second ? (
          <Button
            variant="ghost"
            label={second.label}
            loading={second.loading === true}
            disabled={second.disabled === true}
            onPress={second.onPress}
          />
        ) : null}
        {last ? <Button variant="ghost" label={last.label} onPress={last.onPress} /> : null}
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  center: { flex: 1, justifyContent: "center", padding: space.xxxl },
  // The screen shows dimmed behind (design); no scrim token yet, so Light's ink at 40% in both looks.
  shade: { ...StyleSheet.absoluteFill, backgroundColor: SHADE, opacity: 0.4 },
  card: {
    maxHeight: "100%",
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.surface,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  words: { alignItems: "center", gap: space.md },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.legacy.warningSoft,
  },
  iconText: { ...textStyles.headline, color: colors.legacy.warning },
  title: { ...textStyles.title2, color: colors.legacy.ink, textAlign: "center" },
  body: { ...textStyles.callout, color: colors.legacy.inkMuted, textAlign: "center" },
  children: { alignSelf: "stretch" },
  failed: { ...textStyles.callout, color: colors.legacy.danger, textAlign: "center" },
  buttons: { alignSelf: "stretch", gap: space.sm },
  // 44 pt tap (ui-and-design.md).
  danger: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  off: { opacity: 0.5 },
  dangerText: { ...textStyles.headline, color: colors.legacy.danger },
}));
