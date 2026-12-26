// A notice: an icon, an optional title and a body, no button. Info sits on a soft accent fill
// (design today-businesses-left-out-banner, Figma 209:8834); warning on a muted fill with a
// warning sign (account-change-password-default, Figma 223:21874). The screen picks the words.

import { Text, View } from "react-native";
import { themed, useColors } from "../look";
import { radius, space, textStyles } from "../tokens";
import { Icon } from "./Icon";

export type NoticeTone = "info" | "warning";

export interface NoticeProps {
  title?: string;
  body: string;
  tone?: NoticeTone;
}

export function Notice({ title, body, tone = "info" }: NoticeProps) {
  const colors = useColors();
  const styles = useStyles();
  const warning = tone === "warning";
  // One block for screen readers: title then body.
  return (
    <View
      style={[styles.notice, warning && styles.warning]}
      accessible
      accessibilityLabel={title ? `${title}. ${body}` : body}
    >
      <Icon
        name={warning ? "warning" : "info"}
        color={warning ? colors.legacy.inkMuted : colors.legacy.accent}
      />
      <View style={styles.text}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={[styles.body, warning && styles.warningBody]}>{body}</Text>
      </View>
    </View>
  );
}

const useStyles = themed((colors) => ({
  notice: {
    flexDirection: "row",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.legacy.accentSoft,
  },
  warning: { backgroundColor: colors.legacy.soft },
  text: { flex: 1, gap: space.xs },
  title: { ...textStyles.headline, color: colors.legacy.ink },
  body: { ...textStyles.callout, color: colors.legacy.ink },
  warningBody: { color: colors.legacy.inkMuted },
}));
