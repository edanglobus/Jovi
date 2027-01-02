// Phone BlueWelcome (design/v4/servlex-look/10-log-in-and-customer-pages.webp): the first page, in the logo's blue. The
// app's name is read out with the logo. Its words and buttons scroll when large text needs more than the screen.
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { START_LOGO } from "../icons/logo-line";
import { DayBlue } from "./DayBlue";
import { LogoLine } from "./LogoLine";
import { DimmingPressable } from "./PressArea";
import type { PageInsets } from "./WelcomePage";

export type BlueWelcomeProps = {
  /** Read aloud for the logo: the app's name. */
  name: string;
  title: string;
  line: string;
  /** The first one is white, the main way in. */
  actions: readonly { label: string; onPress: () => void }[];
  /** Small print under them. */
  children?: ReactNode;
  insets: PageInsets;
};

const END = 16;

export function BlueWelcome({ name, title, line, actions, children, insets }: BlueWelcomeProps) {
  return (
    <View className="flex-1 bg-day-middle">
      <DayBlue />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + END,
        }}
      >
        <View className="flex-1 items-center justify-center gap-8 px-8 py-8">
          <View accessible role="img" aria-label={name}>
            <LogoLine done={1} all={1} size={START_LOGO} />
          </View>
          <View className="items-center gap-1">
            <Text
              role="heading"
              className="text-center font-sans text-display font-[700] text-day-text"
            >
              {title}
            </Text>
            <Text className="text-center font-sans text-body text-day-soft">{line}</Text>
          </View>
        </View>
        <View className="gap-2.5 px-4">
          {actions.map(({ label, onPress }, index) => (
            <DimmingPressable
              key={label}
              role="button"
              onPress={onPress}
              className={`min-h-13 items-center justify-center overflow-hidden rounded-full px-5 py-3 ${index === 0 ? "bg-day-action" : ""}`}
            >
              {index === 0 ? null : (
                <View aria-hidden className="absolute inset-0 bg-day-track opacity-50" />
              )}
              <Text
                className={`text-center font-sans text-body font-[600] ${index === 0 ? "text-day-action-text" : "text-day-text"}`}
              >
                {label}
              </Text>
            </DimmingPressable>
          ))}
          {children}
        </View>
      </ScrollView>
    </View>
  );
}
