// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png, phone-new-job.png): the inside of a route
// that opens as a native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { BackWords } from "./BackWords";
import { FormScroll, type FormScrollProps } from "./FormScroll";
import { IconButton } from "./IconButton";
import { TextLink } from "./TextLink";

export type SheetPageProps = {
  title: string;
  /** Over the title, only in the Servlex look: whose page it is. */
  mark?: ReactNode;
  /** A whole sentence as the title ("Mike owes you $834.75"): smaller, so it keeps to one line. */
  isSentence?: boolean;
  /** A short state across from the title ("Draft saved"). */
  titleEnd?: string | undefined;
  /** One line under the title. */
  subtitle?: string;
  /** A sentence under the title, in the size of the content. */
  lead?: string;
  /** Blue words across from the title (Cancel, Done). */
  action?: { label: string; onPress: () => void; disabled?: boolean };
  /** Only in the Servlex look: more blue words, across from the ones over the title ("Decide later"). */
  sideAction?: { label: string; onPress: () => void; disabled?: boolean } | undefined;
  /** An X across from the title, in place of `action`: nothing here waits to be saved. */
  close?: { label: string; onPress: () => void };
  /** Only in the Servlex look, for a long form: the action across from the title, and the footer a bar of its own. */
  isForm?: boolean;
  children: ReactNode;
  /** A calm line under the content. */
  note?: string;
  /** Stays under the content while it scrolls, and over the keyboard: the main button. */
  footer?: ReactNode;
  /** `page` is the warm ground of a screen, for a form made of cards. */
  ground?: "surface" | "page";
  /** The part that scrolls, to bring a card into view. */
  scrollRef?: FormScrollProps["scrollRef"];
  /** Room of the phone's clock, on a route that fills the screen. */
  topInset?: number;
  /** Room of the phone's home bar, from the app's safe area. */
  bottomInset: number;
};

const END = 16;
const TOP = 24;
const FILL = { flex: 1 } as const;

export function SheetPage({
  title,
  mark,
  isSentence = false,
  titleEnd,
  subtitle,
  lead,
  action,
  sideAction,
  close,
  isForm = false,
  children,
  note,
  footer,
  ground = "surface",
  scrollRef,
  topInset = 0,
  bottomInset,
}: SheetPageProps) {
  const isNew = useNewGroups();
  const back = ground === "page" || isNew ? "bg-bg-page" : "bg-bg-surface";
  const room = bottomInset + END;
  const hasFooter = Boolean(footer);
  const newFooter = isForm ? "border-t border-border-default bg-bg-card" : "bg-bg-page";
  const footerLook = isNew ? newFooter : "bg-bg-surface";
  return (
    <View style={FILL}>
      {/* Stays while the rest scrolls, so nothing slides under the sheet's handle. */}
      {/* `collapsable`: an iPhone's `formSheet` takes this view's height off what scrolls. */}
      <View
        collapsable={false}
        className={`gap-0.5 ${back} pb-3 ${isNew ? "px-5" : "px-4"}`}
        style={{ paddingTop: topInset + TOP }}
      >
        <Head
          {...{ title, mark, isSentence, titleEnd, subtitle, action, sideAction, close, isForm }}
        />
      </View>
      {/* Nested: Android's sheet would take the drag. */}
      <FormScroll
        scrollRef={scrollRef}
        nestedScrollEnabled
        // The keyboard and the footer leave little room: a drag gives it back.
        keyboardDismissMode="on-drag"
        className={`flex-1 ${back}`}
        contentContainerStyle={{ paddingBottom: hasFooter ? END : room }}
        bottomInset={bottomInset}
        footer={
          hasFooter ? (
            <View className={`gap-2 px-4 pt-3 ${footerLook}`} style={{ paddingBottom: room }}>
              {footer}
            </View>
          ) : undefined
        }
      >
        <View className="gap-4 px-4 pt-1">
          {lead ? (
            <Text className={`font-sans text-body text-text-secondary ${isNew ? "px-1" : ""}`}>
              {lead}
            </Text>
          ) : null}
          {children}
          {note ? (
            <Text className="font-sans text-body-small text-text-tertiary">{note}</Text>
          ) : null}
        </View>
      </FormScroll>
    </View>
  );
}

function Head({
  title,
  mark,
  isSentence,
  titleEnd,
  subtitle,
  action,
  sideAction,
  close,
  isForm,
}: {
  [Key in
    | "title"
    | "mark"
    | "isSentence"
    | "titleEnd"
    | "subtitle"
    | "action"
    | "sideAction"
    | "close"
    | "isForm"]: SheetPageProps[Key] | undefined;
}) {
  const isNew = useNewGroups();
  const isOver = isNew && !isForm;
  const hasEnd = Boolean(action || close);
  const big = close ? "text-large-title text-[27px] leading-[33px]" : "text-large-title";
  return (
    <>
      {isOver && action ? <OverTitle back={action} side={sideAction} /> : null}
      {isNew && mark ? <View className="pt-4 pb-3">{mark}</View> : null}
      <View
        className={`flex-row items-center justify-between gap-x-4 ${hasEnd ? "" : "flex-wrap"}`}
      >
        <Text
          role="heading"
          className={`font-sans ${isNew && !isSentence ? big : "text-heading-2"} text-text-primary ${hasEnd ? "min-w-0 flex-1" : ""}`}
        >
          {title}
        </Text>
        {titleEnd ? (
          <Text className="font-sans text-body-small text-text-tertiary">{titleEnd}</Text>
        ) : null}
        <HeadEnd action={isOver ? undefined : action} close={close} />
      </View>
      {subtitle ? (
        <Text className="font-sans text-body-small text-text-tertiary">{subtitle}</Text>
      ) : null}
    </>
  );
}

/** Over the title: the way back, and more words across from it. */
function OverTitle({
  back,
  side,
}: {
  back: NonNullable<SheetPageProps["action"]>;
  side: SheetPageProps["sideAction"];
}) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <BackWords {...back} />
      {side ? (
        <TextLink disabled={side.disabled ?? false} onPress={side.onPress}>
          {side.label}
        </TextLink>
      ) : null}
    </View>
  );
}

/** Across from the title. */
function HeadEnd({
  action,
  close,
}: {
  action: SheetPageProps["action"] | undefined;
  close: SheetPageProps["close"] | undefined;
}) {
  return (
    <>
      {action ? (
        <TextLink disabled={action.disabled ?? false} onPress={action.onPress}>
          {action.label}
        </TextLink>
      ) : null}
      {close ? (
        <IconButton
          icon="x"
          look="quiet"
          size={32}
          accessibilityLabel={close.label}
          onPress={close.onPress}
        />
      ) : null}
    </>
  );
}
