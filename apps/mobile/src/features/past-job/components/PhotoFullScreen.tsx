// Full size close photo (design 268:9666): dark screen, Close, the photo fitted, pinch 1x to 4x.
// Pinch is read from two touches (no gesture library); the zoom rule is photoViewer.
import { PressArea, space, textStyles, themed } from "@jovi/ui";
import { useRef } from "react";
import { Image, Modal, PanResponder, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsNewLook } from "../../appearance";
import { PhotoPage } from "../../shell";
import type { FullSizeView } from "../past-job";

type Touch = { pageX: number; pageY: number };
const spread = ([a, b]: readonly Touch[]) =>
  a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;

export function PhotoFullScreen({
  view,
  zoom,
  onPinch,
  onClose,
}: {
  view: FullSizeView;
  zoom: number;
  onPinch: (scale: number) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  const start = useRef({ spread: 0, zoom: 1 });
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const pinch = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (event) => event.nativeEvent.touches.length === 2,
      onMoveShouldSetPanResponder: (event) => event.nativeEvent.touches.length === 2,
      onPanResponderMove: (event) => {
        const now = spread(event.nativeEvent.touches);
        if (!now) return;
        if (!start.current.spread) start.current = { spread: now, zoom: zoomNow.current };
        onPinch((start.current.zoom * now) / start.current.spread);
      },
      onPanResponderRelease: () => {
        start.current = { spread: 0, zoom: 1 };
      },
    }),
  ).current;

  if (isNewLook) {
    return (
      <PhotoPage
        uri={view.url}
        title={view.title}
        line={view.taken}
        hint={view.hint}
        closeLabel={view.close}
        zoom={zoom}
        pinch={pinch.panHandlers}
        onClose={onClose}
      />
    );
  }
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.bar}>
          <PressArea accessibilityRole="button" onPress={onClose}>
            <Text style={styles.light}>{view.close}</Text>
          </PressArea>
          <Text style={styles.light}>{view.title}</Text>
        </View>
        <View style={styles.photoArea} {...pinch.panHandlers}>
          <Image
            source={{ uri: view.url }}
            style={[styles.photo, { transform: [{ scale: zoom }] }]}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.caption}>{view.caption}</Text>
        <Text style={styles.caption}>{view.hint}</Text>
      </SafeAreaView>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.stage.back, padding: space.lg, gap: space.md },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  photoArea: { flex: 1, overflow: "hidden" },
  photo: { flex: 1 },
  light: { ...textStyles.headline, color: colors.stage.words },
  caption: { ...textStyles.caption, color: colors.stage.words, textAlign: "center" },
}));
