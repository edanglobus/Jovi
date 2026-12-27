// Phone TabPage (design/v4/ux-review/phone-money.png): a tab's large title on the page color, with
// its content under it. The title stays while the content scrolls.

import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, Text, View } from "react-native";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";
import { ProgressBar } from "./ProgressBar";
import { TopFade } from "./TopFade";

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
  /** After it (a button): at the row's end, or right after the title when a `backdrop` is there. */
  end?: ReactNode;
  /** Room the phone's status bar takes, from the app's safe area. */
  topInset: number;
  /**
   * A picture behind the title, from the screen's top to where the content starts. `room`: the px it needs
   * under the words, 0 when it stands beside them. `wordsEnd`: how far the title's words, and `end`, go from the screen's start; null until they are measured.
   */
  backdrop?: ((wordsEnd: number | null) => { picture: ReactNode; room: number }) | undefined;
  children: ReactNode;
  /** Stays in place under the content (a PageFooter). */
  footer?: ReactNode;
};

/** The class `px-5` of the title's part. */
const SIDE = 20;
/** Under the title's part, before the content. */
const UNDER_TITLE = 14;
/** The class `pt-1`. */
const OVER_TITLE = 4;
/** Beside the logo and a button, a longer title ("Afternoon, Sam") stays on one line by being smaller. */
const LONG_TITLE = 12;
/** A company's whole name, which would take four lines. */
const LONGEST_TITLE = 28;
const titleSize = (title: string, start: ReactNode) =>
  title.length > (start ? LONG_TITLE : LONGEST_TITLE) ? "text-heading-1" : "text-large-title";
/** Where the background's top color has run into the page's. */
const FADE = 300;

const bottomOf = (behind: { room: number } | undefined) => Math.max(UNDER_TITLE, behind?.room ?? 0);

export function TabPage({
  title,
  subtitle,
  back,
  steps,
  start,
  end,
  topInset,
  backdrop,
  children,
  footer,
}: TabPageProps) {
  const { bg } = useColors();
  const { wordsEnd, measure } = useWordsEnd({ line: Boolean(subtitle), end: Boolean(end) });
  const behind = backdrop?.(wordsEnd);
  const line = subtitle ? (
    // As wide as its words, so they can be measured.
    <View className="max-w-full self-start" onLayout={measure("line", 0)}>
      <Text className="font-sans text-body text-text-tertiary">{subtitle}</Text>
    </View>
  ) : null;
  const isPerson = Boolean(back && start);
  return (
    <View className="flex-1 bg-bg-page">
      {/* A page under a tab has a blue way back, too light to read on a color. */}
      {/* A picture has its own sky, which ends sooner: with both, the end of one shows. */}
      {back || behind ? null : <TopFade from={bg.top} to={bg.page} height={FADE} />}
      <View
        className="px-5"
        style={{
          paddingTop: topInset + OVER_TITLE,
          paddingBottom: bottomOf(behind),
        }}
      >
        <Behind>{behind?.picture}</Behind>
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
              onLayout={measure("title", SIDE)}
              // On a tab, as wide as its words, so `backdrop` starts after them. On a page under a tab,
              // with large text the button goes under the title, not into it.
              className={`font-sans ${titleSize(title, start)} text-text-primary ${back ? "shrink grow basis-auto" : "min-w-0 shrink"}`}
            >
              {title}
            </Text>
          )}
          {end ? (
            // Beside the title, not on top of the picture, and near it: the picture needs the room.
            <View className={behind ? "-ms-1.5" : "ms-auto"} onLayout={measure("end", SIDE)}>
              {end}
            </View>
          ) : null}
        </View>
        {isPerson ? null : line}
      </View>
      <View className="min-h-0 flex-1 gap-4 px-4">{children}</View>
      {footer}
    </View>
  );
}

/** Out of the flow, silent and not pressed. */
const Behind = ({ children }: { children?: ReactNode }) =>
  children ? (
    <View aria-hidden className="absolute inset-0" style={{ pointerEvents: "none" }}>
      {children}
    </View>
  ) : null;

/** Where the longest of the title, its line and what is after it ends; null until all are measured. */
function useWordsEnd(has: { line: boolean; end: boolean }) {
  const [ends, setEnds] = useState({ title: 0, line: 0, end: 0 });
  /** `from`: where its parent starts; `x` counts from there. */
  const measure =
    (part: keyof typeof ends, from: number) =>
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      setEnds((all) => ({ ...all, [part]: from + layout.x + layout.width }));
  const shown = [ends.title, ...(has.line ? [ends.line] : []), ...(has.end ? [ends.end] : [])];
  return { wordsEnd: shown.includes(0) ? null : Math.max(...shown), measure };
}

function Back({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <DimmingPressable
      role="button"
      onPress={onPress}
      className="-ms-1 min-h-11 flex-row items-center gap-1 self-start pe-4"
    >
      <View aria-hidden>
        <Icon name="chevron-back" color={colors.text.link} />
      </View>
      <Text className="shrink font-sans text-body font-[500] text-text-link">{label}</Text>
    </DimmingPressable>
  );
}
