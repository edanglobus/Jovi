// Foundations from the Figma page "Components · Jovi design system", sections 01-03.
// Design: design/components/01-color.png, 02-type.png, 03-spacing-and-radius.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";

const meta: Meta = {
  title: "Foundations",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=41-309",
  },
};
export default meta;

export const Colors: StoryObj = {
  render: () => (
    <View style={styles.grid}>
      {Object.entries(colors).map(([name, value]) => (
        <View key={name} style={styles.swatch}>
          <View style={[styles.chip, { backgroundColor: value }]} />
          <Text style={textStyles.subhead}>{name}</Text>
          <Text style={[textStyles.caption, { color: colors.inkMuted }]}>{value}</Text>
        </View>
      ))}
    </View>
  ),
};

export const Type: StoryObj = {
  render: () => (
    <View style={{ gap: space.md }}>
      {Object.entries(textStyles).map(([name, style]) => (
        <Text key={name} style={[style, { color: colors.ink }]}>
          {name} · {style.fontSize}
        </Text>
      ))}
    </View>
  ),
};

export const SpacingAndRadius: StoryObj = {
  render: () => (
    <View style={{ gap: space.lg }}>
      {Object.entries(space).map(([name, size]) => (
        <View key={name} style={styles.row}>
          <View style={{ width: size, height: 16, backgroundColor: colors.accent }} />
          <Text style={textStyles.caption}>
            space.{name} · {size}
          </Text>
        </View>
      ))}
      {Object.entries(radius).map(([name, r]) => (
        <View key={name} style={styles.row}>
          <View style={[styles.box, { borderRadius: Math.min(r, 24) }]} />
          <Text style={textStyles.caption}>
            radius.{name} · {r}
          </Text>
        </View>
      ))}
    </View>
  ),
};

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.lg },
  swatch: { width: 120, gap: space.xs },
  chip: { height: 56, borderRadius: radius.md, borderWidth: 1, borderColor: colors.separator },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  box: { width: 48, height: 48, backgroundColor: colors.accentSoft },
});
