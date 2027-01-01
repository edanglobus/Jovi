// The picture of an address with no page (B937, design/v4/servlex-look/11-empty-and-error.webp): three doors, 4 0 4,
// and the mascot with a note that names none of them. Decoration only. The web's twin is its LostScene.
import { tokens } from "@jovi/shared";
import { PaleBlue, themed } from "@jovi/ui";
import { Image, View } from "react-native";

/** Of the picture of the doors: only the middle one is whole on a phone. Both widths are said: a picture
 * from the app keeps its own width over an `aspectRatio`. */
const DOORS = 1368 / 720;
const MASCOT = 600 / 467;

export function LostDoors() {
  const styles = useStyles();
  return (
    <View style={styles.scene} aria-hidden importantForAccessibility="no-hide-descendants">
      <PaleBlue />
      <View style={styles.floor} />
      <Image
        source={require("../../../assets/things/doors.webp")}
        style={styles.doors}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      <Image
        source={require("../../../assets/things/lost-mascot.webp")}
        style={styles.mascot}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const useStyles = themed((colors) => ({
  scene: {
    height: 380,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  floor: {
    position: "absolute",
    bottom: 0,
    height: 90,
    width: "100%",
    backgroundColor: colors.bg.selected,
  },
  doors: { position: "absolute", bottom: 46, height: 330, width: 330 * DOORS },
  mascot: { height: 170, width: 170 * MASCOT, marginBottom: tokens.space[2] },
}));
