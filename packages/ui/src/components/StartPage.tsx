// Phone StartPage (design/v4/bax/phone-start.png): while the app opens. The picture sits in the middle,
// as on the phone's own start screen before it, so nothing jumps; the words come under it.
import type { ReactNode } from "react";
import { Text, View } from "react-native";

export type StartPageProps = {
  /** Decoration: silent. */
  picture: ReactNode;
  logo: ReactNode;
  /** One short line: what the wait is for. */
  line: string;
};

export function StartPage({ picture, logo, line }: StartPageProps) {
  return (
    <View className="flex-1 items-center justify-center bg-bg-page">
      <View>
        <View aria-hidden>{picture}</View>
        <View className="absolute inset-x-0 top-full items-center gap-2.5">
          {logo}
          <Text className="text-center font-sans text-body text-text-tertiary">{line}</Text>
        </View>
      </View>
    </View>
  );
}
