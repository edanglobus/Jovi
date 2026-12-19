// An info notice: an icon, a title and a body on a soft accent fill, no button (design
// today-businesses-left-out-banner, Figma 209:8834). The screen picks the words; this draws them.
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";
import { Icon } from "./Icon";

export interface NoticeProps {
  title: string;
  body: string;
}

export function Notice({ title, body }: NoticeProps) {
  // One block for screen readers: title then body.
  return (
    <View style={styles.notice} accessible accessibilityLabel={`${title}. ${body}`}>
      <Icon name="info" color={colors.accent} />
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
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
  text: { flex: 1, gap: space.xs },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.ink },
});
