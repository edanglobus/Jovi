// Phone BottomSheet (design/v4/servlex-look 9-tech, "Closing a job"): one question over the page it is
// about. It fills a route that shows the page under it; a press beside it or on the X closes it.
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SHADE } from "../look";
import { IconButton } from "./IconButton";

export type BottomSheetProps = {
  title: string;
  /** One line under the title; a change is read aloud. */
  line?: string | undefined;
  close: { label: string; onPress: () => void; disabled?: boolean };
  children: ReactNode;
  insets: { top: number; bottom: number };
};

const END = 16;
/** Some of the page stays in sight over the sheet, also in large text. */
const ROOM_OVER = 24;
const SHADED = { ...StyleSheet.absoluteFill, backgroundColor: SHADE, opacity: 0.4 };

export function BottomSheet({ title, line, close, children, insets }: BottomSheetProps) {
  return (
    <View className="flex-1 justify-end" style={{ paddingTop: insets.top + ROOM_OVER }}>
      {/* The X says the same to a screen reader. */}
      <Pressable
        aria-hidden
        accessible={false}
        disabled={close.disabled ?? false}
        onPress={close.onPress}
        style={SHADED}
      />
      <View accessibilityViewIsModal className="shrink overflow-hidden rounded-t-[28px] bg-bg-page">
        <ScrollView
          bounces={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + END }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-3 px-4 pt-4">
            <View className="flex-row items-start gap-3">
              <View className="min-w-0 flex-1 gap-0.5 pt-1">
                <Text role="heading" className="font-sans text-heading-2 text-text-primary">
                  {title}
                </Text>
                {line ? (
                  <Text
                    aria-live="polite"
                    className="font-sans text-body-small text-text-secondary"
                  >
                    {line}
                  </Text>
                ) : null}
              </View>
              <IconButton
                icon="x"
                accessibilityLabel={close.label}
                disabled={close.disabled ?? false}
                onPress={close.onPress}
              />
            </View>
            {children}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
