// Phone BottomSheet (design/v4/servlex-look 9-tech, "Closing a job"): one question over the page it is
// about. It fills a route that shows the page under it; a press beside it or on the X closes it.
import type { ReactElement, ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { WhiteCard } from "../group-look";
import { SHADE } from "../look";
import { IconButton } from "./IconButton";
import { OverKeyboard } from "./OverKeyboard";
import { TextLink } from "./TextLink";

export type BottomSheetProps = {
  title: string;
  /** One line under the title; a change is read aloud. */
  line?: string | undefined;
  close: { label: string; onPress: () => void; disabled?: boolean };
  /** Blue words under the title's line. */
  action?: { label: string; onPress: () => void } | undefined;
  children?: ReactNode;
  /** Stays under the content while it scrolls. */
  footer?: ReactElement | undefined;
  insets: { top: number; bottom: number };
};

const END = 16;
/** Some of the page stays in sight over the sheet, also in large text. */
const ROOM_OVER = 24;
/** From this text size the footer scrolls with the rest: three buttons would leave no room for the words. */
const BIG_TEXT = 1.5;
const SHADED = { ...StyleSheet.absoluteFill, backgroundColor: SHADE, opacity: 0.4 };

export function BottomSheet({
  title,
  line,
  action,
  close,
  children,
  footer,
  insets,
}: BottomSheetProps) {
  const { fontScale } = useWindowDimensions();
  const isFooterFixed = footer !== undefined && fontScale < BIG_TEXT;
  const actions = footer ? <WhiteCard>{footer}</WhiteCard> : null;
  const sheet = (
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
          // With a fixed footer `OverKeyboard` does it, and both would lift twice.
          automaticallyAdjustKeyboardInsets={!isFooterFixed}
          contentContainerStyle={{ paddingBottom: isFooterFixed ? END : insets.bottom + END }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-3 px-4 pt-4">
            <View className="flex-row items-start gap-3">
              <View className="min-w-0 flex-1 gap-0.5 pt-1">
                <Text
                  role="heading"
                  className="font-sans text-title text-[20px] leading-[26px] text-text-primary"
                >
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
                {action ? <TextLink onPress={action.onPress}>{action.label}</TextLink> : null}
              </View>
              <IconButton
                icon="x"
                look="quiet"
                size={32}
                accessibilityLabel={close.label}
                disabled={close.disabled ?? false}
                onPress={close.onPress}
              />
            </View>
            {/* The sheet is gray: a second button is gray on it with no line. */}
            <WhiteCard>{children}</WhiteCard>
            {isFooterFixed || !actions ? null : <View className="gap-2 pt-1">{actions}</View>}
          </View>
        </ScrollView>
        {isFooterFixed ? (
          <View className="gap-2 px-4 pt-2" style={{ paddingBottom: insets.bottom + END }}>
            {actions}
          </View>
        ) : null}
      </View>
    </View>
  );
  if (!isFooterFixed) return sheet;
  return <OverKeyboard bottomInset={insets.bottom}>{sheet}</OverKeyboard>;
}
