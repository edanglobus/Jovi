// Phone WelcomePage (design/v4/bax/phone-welcome.png, Figma 413:334): the mascot on his yellow, over a
// sheet with the ways in. The picture is decoration: silent, and smaller when the sheet needs the room.
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { FLOAT_SHADOW } from "../shadows";

/** Room the phone's own bars take, from the app's safe area. */
export type PageInsets = { top: number; bottom: number };

export type WelcomePageProps = {
  logo: ReactNode;
  /** A square picture that fills the room it is given. */
  picture: ReactNode;
  title: string;
  subtitle: string;
  /** The buttons. */
  children: ReactNode;
  /** Small print under them. */
  note?: string;
  insets?: PageInsets;
};

// The picture's empty foot goes behind the sheet, so he stands close to it.
const PICTURE = { aspectRatio: 1, maxHeight: "110%", marginBottom: "-8%" } as const;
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
    <View className="flex-1 overflow-hidden bg-bg-mascot" style={{ paddingTop: insets.top }}>
      <View aria-hidden className="min-h-0 flex-1 items-center justify-end">
        <View className="w-full max-w-[480px]" style={PICTURE}>
          {picture}
        </View>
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
