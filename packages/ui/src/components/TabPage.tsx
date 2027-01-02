// Phone TabPage (design/v4/ux-review/phone-money.png): a large title on the page color, with its content
// under it. On a tab the title moves away with the content, and a small bar takes its place
// (spec 2026-12-28-1000-full-page-backgrounds). On a page under a tab it stays.

import { lineMark } from "@jovi/shared";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  type ScrollViewProps,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useColors } from "../look";
import { OnPictureContext } from "../on-picture";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";
import { ProgressBar } from "./ProgressBar";
import { TopFade } from "./TopFade";

export type TitleInScroll = {
  title: ReactNode;
  /** For the scroll view, so the small bar knows when to show. */
  onScroll: NonNullable<ScrollViewProps["onScroll"]>;
};

export type TabPageProps = {
  title: string;
  /** No large title: the page starts with a field that says it (Find). The way back stays. */
  isTitleHidden?: boolean;
  /** One line under the title; with `back` and `start` (a person's page) beside `start` too. */
  subtitle?: string;
  /** A small line above the title, for the new look: "Monday, December 28". */
  over?: string | undefined;
  /** The way back, above the title: "‹ Me". `isClose`: an X, for what the page stops; its words are only read aloud. */
  back?: { label: string; onPress: () => void; isClose?: boolean };
  /** Across from `back`: "Edit", or the job's number. */
  backEnd?: ReactNode;
  /** Red words under the title: "Chris is 25 min late". */
  isSubtitleLate?: boolean;
  /** How far a flow of a few steps is, above the title. `label` says it: "Step 1 of 2". */
  steps?: { label: string; value: number; max: number };
  /** Before the title (the logo). */
  start?: ReactNode;
  /** At the end of its row (a button). */
  end?: ReactNode;
  /** Room the phone's status bar takes, from the app's safe area. */
  topInset: number;
  /** Behind all of a tab, which it fills; it stays while the page moves. `top`: its color at the screen's top. */
  background?: { picture: ReactNode; top: string } | undefined;
  /** In the small bar, where the title may be too long: "Today". */
  shortTitle?: string;
  /** A function: the title moves with the content, which puts it first in what scrolls (16 px from the sides). */
  children: ReactNode | ((scroll: TitleInScroll) => ReactNode);
  /** Stays in place under the content (a PageFooter). */
  footer?: ReactNode;
};

/** The class `pt-1`. */
const OVER_TITLE = 4;
/** Beside the logo and a button, a longer title ("Afternoon, Sam") stays on one line by being smaller. */
const LONG_TITLE = 12;
/** A company's whole name, which would take four lines. */
const LONGEST_TITLE = 28;
const titleSize = (title: string, start: ReactNode) =>
  title.length > (start ? LONG_TITLE : LONGEST_TITLE) ? "text-heading-1" : "text-large-title";
/** The small bar, under the status bar. */
const BAR = 48;

export function TabPage({
  topInset,
  background,
  shortTitle,
  children,
  footer,
  ...head
}: TabPageProps) {
  const { bg } = useColors();
  const isMoving = typeof children === "function";
  const { place, onScroll, onLayout, onNewScroll } = useTitlePlace(topInset);
  const titleRow = (
    <Head
      {...head}
      topInset={topInset}
      isMoving={isMoving}
      isGone={place === "gone"}
      isOnPicture={background !== undefined}
      onLayout={onLayout}
      onNew={onNewScroll}
    />
  );
  return (
    <View className="flex-1 bg-bg-page">
      {background ? (
        <View aria-hidden style={{ ...FILL, pointerEvents: "none" }}>
          {background.picture}
        </View>
      ) : null}
      {place === "top" ? null : (
        <ScrolledBar
          title={place === "gone" ? (shortTitle ?? head.title) : null}
          end={head.end}
          topInset={topInset}
          color={background?.top ?? bg.page}
        />
      )}
      {isMoving ? (
        <OnPictureContext value={background !== undefined}>
          <View className="min-h-0 flex-1">{children({ title: titleRow, onScroll })}</View>
        </OnPictureContext>
      ) : (
        <>
          {titleRow}
          <View className="min-h-0 flex-1 gap-4 px-4">{children}</View>
        </>
      )}
      {footer}
    </View>
  );
}

/** The way back, the steps, and the title's row with its line. */
function Head({
  title,
  isTitleHidden = false,
  subtitle,
  over,
  back,
  backEnd,
  isSubtitleLate = false,
  steps,
  start,
  end,
  topInset,
  isMoving,
  isGone,
  isOnPicture,
  onLayout,
  onNew,
}: Pick<
  TabPageProps,
  | "title"
  | "isTitleHidden"
  | "subtitle"
  | "isSubtitleLate"
  | "over"
  | "back"
  | "backEnd"
  | "steps"
  | "start"
  | "end"
  | "topInset"
> & {
  isMoving: boolean;
  /** Its button is in the small bar now. */
  isGone: boolean;
  isOnPicture: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  /** A new title is in a new scroll view, which starts at its top. */
  onNew: () => void;
}) {
  useEffect(onNew, [onNew]);
  // Over a background a line stands on that color, where the lighter gray is hard to read.
  const gray = isOnPicture ? "text-text-secondary" : "text-text-tertiary";
  const line = subtitle ? <Subtitle text={subtitle} gray={gray} isLate={isSubtitleLate} /> : null;
  const isPerson = Boolean(back && start);
  return (
    <View
      // What scrolls has 16 of the 20 at the sides, and its own space after the title.
      className={isMoving ? "px-1" : "px-5 pb-3.5"}
      style={{ paddingTop: topInset + OVER_TITLE }}
    >
      {back ? <Back {...back} end={backEnd} /> : null}
      {steps ? (
        <View className="py-3">
          <ProgressBar {...steps} steps />
        </View>
      ) : null}
      {over ? <Text className={`font-sans text-body-small ${gray}`}>{over}</Text> : null}
      {isTitleHidden ? null : (
        <View
          onLayout={onLayout}
          className={`min-h-11 flex-row items-center gap-3 ${back ? "flex-wrap" : ""}`}
        >
          <TitleWords title={title} start={start} isUnder={Boolean(back)} line={line} />
          {end ? (
            <View aria-hidden={isGone} className="ms-auto">
              {end}
            </View>
          ) : null}
        </View>
      )}
      {isPerson ? null : line}
    </View>
  );
}

/** The title after the logo; on a person's page beside their picture, with its line. */
function TitleWords({
  title,
  start,
  isUnder,
  line,
}: Pick<TabPageProps, "title" | "start"> & {
  /** On a page under a tab, which has a way back. */
  isUnder: boolean;
  line: ReactNode;
}) {
  if (isUnder && start) {
    return (
      // A long name or large text: the button goes under both, the name isn't cut to letters.
      <View className="shrink grow basis-auto flex-row items-center gap-3">
        {start}
        <View className="min-w-0 shrink">
          <Text role="heading" className="font-sans text-heading-1 text-text-primary">
            {`${lineMark(title)}${title}`}
          </Text>
          {line}
        </View>
      </View>
    );
  }
  return (
    <>
      {start}
      <Text
        role="heading"
        // Under a tab, with large text the button goes under the title, not into it.
        className={`font-sans ${titleSize(title, start)} text-text-primary ${isUnder ? "shrink grow basis-auto" : "min-w-0 shrink"}`}
      >
        {`${lineMark(title)}${title}`}
      </Text>
    </>
  );
}

/** Over what scrolls: under the clock at once, and with the title gone its short name and button. */
function ScrolledBar({
  title,
  end,
  topInset,
  color,
}: {
  title: string | null;
  end: ReactNode;
  topInset: number;
  color: string;
}) {
  return (
    <View style={{ position: "absolute", top: 0, start: 0, end: 0, zIndex: 1 }}>
      <View style={{ paddingTop: topInset, backgroundColor: color }}>
        {title === null ? null : (
          <View className="flex-row items-center justify-end px-5" style={{ height: BAR }}>
            <View
              // The title itself, up in the list, is the heading.
              aria-hidden
              className="absolute inset-0 items-center justify-center px-20"
              style={{ pointerEvents: "none" }}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                className="font-sans text-body font-[600] text-text-primary"
              >
                {`${lineMark(title)}${title}`}
              </Text>
            </View>
            {end}
          </View>
        )}
      </View>
      <View style={{ height: SOFT_EDGE, pointerEvents: "none" }}>
        <TopFade from={color} height="100%" />
      </View>
    </View>
  );
}

type TitlePlace = "top" | "moving" | "gone";

/** Where the title's row is while the content scrolls. */
function useTitlePlace(topInset: number) {
  const [place, setPlace] = useState<TitlePlace>("top");
  /** From the content's start to the end of the title's row. */
  const rowEnd = useRef(topInset + BAR);
  return {
    place,
    onNewScroll: useCallback(() => setPlace("top"), []),
    onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      rowEnd.current = layout.y + layout.height;
    },
    onScroll: (({ nativeEvent: { contentOffset } }) => {
      // Gone once the row is under the bar.
      const isGone = contentOffset.y >= rowEnd.current - topInset - BAR / 4;
      setPlace(contentOffset.y <= 1 ? "top" : isGone ? "gone" : "moving");
    }) satisfies TitleInScroll["onScroll"],
  };
}

const FILL: ViewStyle = { position: "absolute", top: 0, bottom: 0, start: 0, end: 0 };
/** Under the bar, where the list goes out of sight. */
const SOFT_EDGE = 12;

function Subtitle({ text, gray, isLate }: { text: string; gray: string; isLate: boolean }) {
  const { step } = useColors();
  return (
    <Text
      className={`font-sans text-body ${isLate ? "font-[500]" : gray}`}
      style={isLate ? { color: step.lateText } : undefined}
    >
      {`${lineMark(text)}${text}`}
    </Text>
  );
}

function Back({
  label,
  onPress,
  isClose = false,
  end,
}: {
  label: string;
  onPress: () => void;
  isClose?: boolean;
  end: ReactNode;
}) {
  const colors = useColors();
  const button = (
    <DimmingPressable
      role="button"
      aria-label={isClose ? label : undefined}
      onPress={onPress}
      className="-ms-1 min-h-11 min-w-11 shrink flex-row items-center gap-1 self-start pe-4"
    >
      <View aria-hidden>
        <Icon name={isClose ? "x" : "chevron-back"} color={colors.text.link} />
      </View>
      {isClose ? null : (
        <Text className="shrink font-sans text-body font-[500] text-text-link">{label}</Text>
      )}
    </DimmingPressable>
  );
  if (!end) return button;
  return (
    <View className="flex-row items-center justify-between gap-3">
      {button}
      {end}
    </View>
  );
}
