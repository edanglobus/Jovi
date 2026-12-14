// Back button and large title of the notification screens (designs 150:7968, 150:8016).
import { colors, IconButton, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function Header({ title, below }: { title: string; below?: string }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel={t("notifications.back")}
        onPress={() => router.back()}
      />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {below ? <Text style={styles.below}>{below}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md },
  title: { ...textStyles.largeTitle, color: colors.ink },
  below: { ...textStyles.callout, color: colors.inkMuted },
});
