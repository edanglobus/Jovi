// Phone Logo (design/v4/login): the app icon and the word, read once.
import { Image, type ImageSourcePropType, Text, View } from "react-native";

export type LogoProps = {
  /** The word, "Servlex". */
  label: string;
  /** The app icon's picture. */
  mark: ImageSourcePropType;
  /** The icon only; the word stays for screen readers. */
  collapsed?: boolean;
  /** The icon's width and height. */
  size?: number;
};

export function Logo({ label, mark, collapsed = false, size = 36 }: LogoProps) {
  // The same corners at every size: a quarter, as in the app icon.
  const picture = (
    <Image
      source={mark}
      style={{ width: size, height: size, borderRadius: size / 4 }}
      accessibilityIgnoresInvertColors
    />
  );
  if (collapsed) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        {picture}
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-2.5">
      <View aria-hidden>{picture}</View>
      <Text className="font-sans text-title text-text-primary">{label}</Text>
    </View>
  );
}
