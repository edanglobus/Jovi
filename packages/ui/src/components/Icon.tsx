// Figma "Icon/*" glyphs, drawn with borders (no icon font or SVG yet). Used by IconButton and rows.
import { I18nManager, StyleSheet, View } from "react-native";
import { colors } from "../tokens";

/** Icons drawn so far; more come with the screens that need them. */
export type IconName =
  | "chevron-back"
  | "chevron-forward"
  | "bookmark"
  | "info"
  | "undo"
  | "warning";

export interface IconProps {
  name: IconName;
  color?: string;
}

export function Icon({ name, color = colors.ink }: IconProps) {
  if (name === "bookmark") return <Bookmark color={color} />;
  if (name === "info") return <Info color={color} />;
  if (name === "undo") return <Undo color={color} />;
  if (name === "warning") return <Warning color={color} />;
  return <Chevron color={color} back={name === "chevron-back"} />;
}

// A chevron from the start and bottom borders of a square, turned 45 degrees so its corner points
// to the start side (back) or, turned the other way, to the end side (forward). In right-to-left
// the start border is on the right, so each turns the other way.
function Chevron({ color, back }: { color: string; back: boolean }) {
  // Boolean(): react-native-web leaves isRTL undefined.
  const toStart = back !== Boolean(I18nManager.isRTL);
  return (
    <View
      style={[
        back ? styles.chevronBack : styles.chevronForward,
        { borderColor: color, transform: [{ rotate: toStart ? "45deg" : "225deg" }] },
      ]}
    />
  );
}

// An outlined ribbon: three sides of a box, and two slanted bars meeting in the notch. Each bar
// rises toward the middle, so in right-to-left (start on the right) the turns swap.
function Bookmark({ color }: { color: string }) {
  const turn = I18nManager.isRTL ? -1 : 1;
  return (
    <View style={styles.bookmark}>
      <View style={[styles.ribbon, { borderColor: color }]} />
      <View
        style={[
          styles.bar,
          styles.barStart,
          { backgroundColor: color, transform: [{ rotate: `${-40 * turn}deg` }] },
        ]}
      />
      <View
        style={[
          styles.bar,
          styles.barEnd,
          { backgroundColor: color, transform: [{ rotate: `${40 * turn}deg` }] },
        ]}
      />
    </View>
  );
}

// An outlined circle with an "i": a dot over a short bar. The same both ways, so no RTL turn.
function Info({ color }: { color: string }) {
  return (
    <View style={[styles.info, { borderColor: color }]}>
      <View style={[styles.infoDot, { backgroundColor: color }]} />
      <View style={[styles.infoBar, { backgroundColor: color }]} />
    </View>
  );
}

// Figma "Icon/undo": an open arc like a rainbow that rises from the lower start, goes over the top
// and comes down a little lower on the end side, plus a corner head (start and bottom borders) at
// the start end pointing down and to the start side. The arc is a ring with only its top and end
// borders drawn (half a ring), tipped toward the start. It means "back", so it mirrors in
// right-to-left: start and end swap on their own; only the tip's turn flips.
function Undo({ color }: { color: string }) {
  // Boolean(): react-native-web leaves isRTL undefined.
  const tip = I18nManager.isRTL ? "30deg" : "-30deg";
  return (
    <View style={styles.undo}>
      <View
        style={[
          styles.undoArc,
          { borderTopColor: color, borderEndColor: color, transform: [{ rotate: tip }] },
        ]}
      />
      <View style={[styles.undoHead, { borderColor: color }]} />
    </View>
  );
}

// An outlined triangle with a "!": a flat base and two sides leaning in to meet at the top, and a
// short bar over a dot. The same both ways, so no RTL turn.
function Warning({ color }: { color: string }) {
  return (
    <View style={styles.warning}>
      <View style={[styles.warningSide, styles.warningStart, { backgroundColor: color }]} />
      <View style={[styles.warningSide, styles.warningEnd, { backgroundColor: color }]} />
      <View style={[styles.warningBase, { backgroundColor: color }]} />
      <View style={[styles.warningBar, { backgroundColor: color }]} />
      <View style={[styles.warningDot, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  chevronBack: {
    width: 11,
    height: 11,
    borderStartWidth: 2,
    borderBottomWidth: 2,
    marginStart: 4,
  },
  chevronForward: {
    width: 9,
    height: 9,
    borderStartWidth: 2,
    borderBottomWidth: 2,
    marginEnd: 4,
  },
  bookmark: { width: 14, height: 18 },
  ribbon: {
    position: "absolute",
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    borderTopWidth: 2,
    borderStartWidth: 2,
    borderEndWidth: 2,
    borderTopStartRadius: 2,
    borderTopEndRadius: 2,
  },
  info: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  infoDot: { width: 2.5, height: 2.5, borderRadius: 1.25 },
  infoBar: { width: 2, height: 7, borderRadius: 1 },
  undo: { width: 20, height: 20 },
  // Sides 20.6 long from the base corners (0,18) and (20,18) to the top (10,0), centred on
  // their middles and turned about 61 degrees.
  warning: { width: 20, height: 19 },
  warningSide: { position: "absolute", top: 8, width: 20.6, height: 2, borderRadius: 1 },
  warningStart: { start: -5.3, transform: [{ rotate: "-61deg" }] },
  warningEnd: { start: 4.7, transform: [{ rotate: "61deg" }] },
  warningBase: { position: "absolute", top: 17, start: 0, width: 20, height: 2, borderRadius: 1 },
  warningBar: { position: "absolute", top: 6.5, start: 9, width: 2, height: 6, borderRadius: 1 },
  warningDot: { position: "absolute", top: 13.5, start: 9, width: 2, height: 2, borderRadius: 1 },
  undoArc: {
    position: "absolute",
    top: 4.5,
    start: 1,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "transparent",
  },
  undoHead: {
    position: "absolute",
    top: 6,
    start: 1.3,
    width: 6.4,
    height: 6.4,
    borderStartWidth: 2,
    borderBottomWidth: 2,
  },
  bar: { position: "absolute", top: 13.5, width: 9.5, height: 2, borderRadius: 1 },
  barStart: { start: -1.25 },
  barEnd: { end: -1.25 },
});
