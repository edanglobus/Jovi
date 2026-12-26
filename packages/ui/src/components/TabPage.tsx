// Phone TabPage (design/v4/ux-review/phone-money.png): a tab's large title on the page color, with
// its content under it. The title stays while the content scrolls.

import { tokens } from "@jovi/tokens";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "./Icon";
import { ProgressBar } from "./ProgressBar";

export type TabPageProps = {
  title: string;
  /** One line under the title; with `back` and `start` (a person's page) beside `start` too. */
  subtitle?: string;
  /** The way back, above the title: "‹ Me". */
  back?: { label: string; onPress: () => void };
  /** How far a flow of a few steps is, above the title. `label` says it: "Step 1 of 2". */
  steps?: { label: string; value: number; max: number };
  /** Before the title (the logo). */
  start?: ReactNode;
  /** After it (a button). */
  end?: ReactNode;
  /** Room the phone's status bar takes, from the app's safe area. */
  topInset: number;
  children: ReactNode;
};

export function TabPage({
  title,
  subtitle,
  back,
  steps,
  start,
  end,
  topInset,
  children,
}: TabPageProps) {
  const line = subtitle ? (
    <Text className="font-sans text-body text-text-tertiary">{subtitle}</Text>
  ) : null;
  const isPerson = Boolean(back && start);
  return (
    <View className="flex-1 bg-bg-page" style={{ paddingTop: topInset }}>
      <View className="px-5 pt-1 pb-3.5">
        {back ? <Back {...back} /> : null}
        {steps ? (
          <View className="py-3">
            <ProgressBar {...steps} steps />
          </View>
        ) : null}
        <View className={`min-h-11 flex-row items-center gap-3 ${back ? "flex-wrap" : ""}`}>
          {isPerson ? null : start}
          {isPerson ? (
            // A long name or large text: the button goes under both, the name isn't cut to letters.
            <View className="shrink grow basis-auto flex-row items-center gap-3">
              {start}
              <View className="min-w-0 shrink">
                <Text role="heading" className="font-sans text-heading-1 text-text-primary">
                  {title}
                </Text>
                {line}
              </View>
            </View>
          ) : (
            <Text
              role="heading"
              // A page under a tab: with large text the button goes under the title, not into it.
              className={`font-sans text-large-title text-text-primary ${back ? "shrink grow basis-auto" : "min-w-0 flex-1"}`}
            >
              {title}
            </Text>
          )}
          {end}
        </View>
        {isPerson ? null : line}
      </View>
      <View className="min-h-0 flex-1 gap-4 px-4">{children}</View>
    </View>
  );
}

function Back({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      className="-ms-1 min-h-11 flex-row items-center gap-1 self-start pe-4"
    >
      <View aria-hidden>
        <Icon name="chevron-back" color={tokens.color.semantic.text.link} />
      </View>
      <Text className="shrink font-sans text-body font-[500] text-text-link">{label}</Text>
    </Pressable>
  );
}
