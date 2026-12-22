// Phone Logo (design/v4/login): the app icon and the word, read once.
import { Image, type ImageSourcePropType, Text, View } from "react-native";

export type LogoProps = {
  /** The word, "Servlex". */
  label: string;
  /** The app icon's picture. */
  mark: ImageSourcePropType;
};

const MARK = { width: 36, height: 36, borderRadius: 9 };

export function Logo({ label, mark }: LogoProps) {
  return (
    <View className="flex-row items-center gap-2.5">
      <View aria-hidden>
        <Image source={mark} style={MARK} accessibilityIgnoresInvertColors />
      </View>
      <Text className="font-sans text-title text-text-primary">{label}</Text>
    </View>
  );
}
