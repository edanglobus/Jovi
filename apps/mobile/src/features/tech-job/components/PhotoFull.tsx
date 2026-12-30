// The kept close photo full size (B67): a plain full-screen view; a tap or Close leaves.
import { tokens } from "@jovi/shared";
import { Button, PressArea, themed } from "@jovi/ui";
import { Image, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { PhotoPage } from "../../shell";

export function PhotoFull({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  if (isNewLook) {
    return uri ? (
      <PhotoPage
        uri={uri}
        title={t("close.photo.title")}
        closeLabel={t("close.photo.closeFull")}
        onClose={onClose}
      />
    ) : null;
  }
  return (
    <Modal visible={uri !== null} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <PressArea
          accessibilityRole="button"
          accessibilityLabel={t("close.photo.closeFull")}
          style={styles.photo}
          onPress={onClose}
        >
          {uri ? <Image source={{ uri }} style={styles.photo} resizeMode="contain" /> : null}
        </PressArea>
        <Button variant="secondary" onPress={onClose}>
          {t("close.photo.closeFull")}
        </Button>
      </SafeAreaView>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  screen: {
    flex: 1,
    gap: tokens.space[4],
    padding: tokens.space[4],
    backgroundColor: colors.stage.back,
  },
  photo: { flex: 1 },
}));
