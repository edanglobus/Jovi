// The kept close photo full size (B67): a plain full-screen view; a tap or Close leaves.
import { tokens } from "@jovi/shared";
import { Button } from "@jovi/ui";
import { Image, Modal, Pressable, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";

export function PhotoFull({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  return (
    <Modal visible={uri !== null} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("close.photo.closeFull")}
          style={styles.photo}
          onPress={onClose}
        >
          {uri ? <Image source={{ uri }} style={styles.photo} resizeMode="contain" /> : null}
        </Pressable>
        <Button variant="secondary" onPress={onClose}>
          {t("close.photo.closeFull")}
        </Button>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: tokens.space[4],
    padding: tokens.space[4],
    backgroundColor: tokens.color.semantic.text.primary,
  },
  photo: { flex: 1 },
});
