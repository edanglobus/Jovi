// Phone DetailPage (design/v4/ux-review/phone-tech-job.png): a page about one thing, opened from a list.
// Back and a short title at the top, what scrolls, and a bar at the bottom for the one main button.

import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import type { PageInsets } from "./WelcomePage";

export type DetailPageProps = {
  title: string;
  onBack: () => void;
  backLabel: string;
  /** Scrolls. */
  children: ReactNode;
  /** Stays in place under it. Nothing to show: leave it out, and there is no bar. */
  footer?: ReactNode;
  /** Room of the phone's status bar and home bar, from the app's safe area. */
  insets: PageInsets;
};

const END = 16;

export function DetailPage({
  title,
  onBack,
  backLabel,
  children,
  footer,
  insets,
}: DetailPageProps) {
  const colors = useColors();
  // Centered between two equal sides; with large text the sides keep the width they need.
  const side = useRoomy() ? "flex-1" : "flex-none";
  const room = insets.bottom + END;
  const hasFooter = footer !== undefined;
  return (
    <View className="flex-1 bg-bg-page" style={{ paddingTop: insets.top }}>
      <View className="min-h-11 flex-row items-center justify-between gap-3 px-4">
        <View className={`items-start ${side}`}>
          <Pressable role="button" aria-label={backLabel} onPress={onBack}>
            {({ pressed }) => (
              <View
                className={`min-h-11 min-w-11 flex-row items-center gap-1 ${pressed ? "opacity-60" : "opacity-100"}`}
              >
                <Icon name="chevron-back" color={colors.text.link} />
                <Text className="shrink font-sans text-body text-text-link">{backLabel}</Text>
              </View>
            )}
          </Pressable>
        </View>
        <Text role="heading" className="shrink font-sans text-body font-[600] text-text-primary">
          {title}
        </Text>
        <View className={side} />
      </View>
      <ScrollView
        className="flex-1"
        // A field stays over the keyboard, and a button works at the first press while typing.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: hasFooter ? END : room }}
      >
        <View className="gap-4 px-4 pt-2">{children}</View>
      </ScrollView>
      {hasFooter ? (
        <View
          className="gap-2 border-t border-border-default bg-bg-surface px-4 pt-3"
          style={{ paddingBottom: room }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}
