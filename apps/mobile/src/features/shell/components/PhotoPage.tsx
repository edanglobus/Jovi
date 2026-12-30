// A photo, big, in the new look (design/v4/servlex-look/30-on-one-job, "A photo, big"): a black page with the X
// at the start, what it is in the middle, and who took it under it.
import { tokens } from "@jovi/shared";
import { IconButton, PHOTO_STAGE, space } from "@jovi/ui";
import { StatusBar } from "expo-status-bar";
import { type GestureResponderHandlers, Image, Modal, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function PhotoPage({
  uri,
  title,
  line,
  hint,
  closeLabel,
  zoom = 1,
  pinch,
  onClose,
}: {
  uri: string;
  title: string;
  /** Who took it and when. */
  line?: string;
  hint?: string;
  closeLabel: string;
  zoom?: number;
  pinch?: GestureResponderHandlers;
  onClose: () => void;
}) {
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.page}>
        <View style={styles.bar}>
          <IconButton
            icon="x"
            look="onStage"
            size={PRESS}
            accessibilityLabel={closeLabel}
            onPress={onClose}
          />
          <Text role="heading" style={styles.title}>
            {title}
          </Text>
          <View style={styles.end} />
        </View>
        <View style={styles.photoArea} {...pinch}>
          <Image
            source={{ uri }}
            accessibilityLabel={title}
            style={[styles.photo, { transform: [{ scale: zoom }] }]}
            resizeMode="contain"
          />
        </View>
        <View style={styles.words}>
          {line ? <Text style={styles.line}>{line}</Text> : null}
          {hint ? <Text style={styles.line}>{hint}</Text> : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const PRESS = 44;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PHOTO_STAGE.back },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.sm },
  title: { ...tokens.text.label, flex: 1, textAlign: "center", color: PHOTO_STAGE.words },
  // As wide as the X, so the title is in the middle.
  end: { width: PRESS },
  photoArea: { flex: 1, overflow: "hidden", marginVertical: space.md },
  photo: { flex: 1 },
  words: { gap: space.xs, paddingHorizontal: space.lg, paddingBottom: space.lg },
  line: { ...tokens.text.bodySmall, color: PHOTO_STAGE.words },
});
