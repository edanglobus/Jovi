// A notice: an icon, an optional title and a body, no button. Info sits on a soft accent fill
// (design today-businesses-left-out-banner, Figma 209:8834); warning on a muted fill with a
// warning sign (account-change-password-default, Figma 223:21874). The screen picks the words.
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";
import { Icon } from "./Icon";

export type NoticeTone = "info" | "warning";

export interface NoticeProps {
  title?: string;
  body: string;
  tone?: NoticeTone;
}

export function Notice({ title, body, tone = "info" }: NoticeProps) {
  const warning = tone === "warning";
  // One block for screen readers: title then body.
  return (
    <View
      style={[styles.notice, warning && styles.warning]}
      accessible
      accessibilityLabel={title ? `${title}. ${body}` : body}
    >
      <Icon name={warning ? "warning" : "info"} color={warning ? colors.inkMuted : colors.accent} />
      <View style={styles.text}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={[styles.body, warning && styles.warningBody]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: "row",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
  },
  warning: { backgroundColor: colors.soft },
  text: { flex: 1, gap: space.xs },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.ink },
  warningBody: { color: colors.inkMuted },
});
