// The kept close photo full size (B67): a plain full-screen view; a tap or Close leaves.
import { LegacyButton as Button, colors, space } from "@jovi/ui";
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
        <Button variant="tinted" label={t("close.photo.closeFull")} onPress={onClose} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.lg, padding: space.lg, backgroundColor: colors.ink },
  photo: { flex: 1 },
});
