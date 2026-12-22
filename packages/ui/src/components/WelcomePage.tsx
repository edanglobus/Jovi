// Phone WelcomePage (design/v4/login, Figma 362:5990): the app's own picture behind a sheet with
// the ways in. The picture is decoration: silent, and cut by the sheet.
import type { ReactNode } from "react";
import { Image, type ImageSourcePropType, ScrollView, Text, View } from "react-native";
import { FLOAT_SHADOW } from "../shadows";

/** Room the phone's own bars take, from the app's safe area. */
export type PageInsets = { top: number; bottom: number };

export type WelcomePageProps = {
  logo: ReactNode;
  /** The phone's picture, with a clear background. */
  picture: ImageSourcePropType;
  title: string;
  subtitle: string;
  /** The buttons. */
  children: ReactNode;
  /** Small print under them. */
  note?: string;
  insets?: PageInsets;
};

// The picture's own shape (Figma 362:4803).
const PICTURE = { width: "73%", aspectRatio: 438 / 924 } as const;
const ABOVE = 24;
const UNDER = 16;
/** Large text can make the sheet taller than the screen: then it scrolls. */
const SHEET = { maxHeight: "85%" } as const;

export function WelcomePage({
  logo,
  picture,
  title,
  subtitle,
  children,
  note,
  insets = { top: 0, bottom: 0 },
}: WelcomePageProps) {
  return (
    <View className="flex-1 justify-end overflow-hidden bg-bg-selected">
      <View
        aria-hidden
        className="absolute inset-x-0 top-0 items-center"
        style={{ paddingTop: insets.top + ABOVE }}
      >
        <Image source={picture} style={PICTURE} accessibilityIgnoresInvertColors />
      </View>
      <View
        className="mx-2 rounded-[32px] bg-bg-surface"
        style={[SHEET, FLOAT_SHADOW, { marginBottom: Math.max(insets.bottom, UNDER) }]}
      >
        <ScrollView bounces={false}>
          <View className="gap-7 p-6">
            {logo}
            <View className="gap-1.5">
              <Text role="heading" className="font-sans text-heading-1 text-text-primary">
                {title}
              </Text>
              <Text className="font-sans text-body text-text-tertiary">{subtitle}</Text>
            </View>
            <View className="gap-3">{children}</View>
            {note ? (
              <Text className="text-center font-sans text-caption font-[400] text-text-tertiary">
                {note}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
