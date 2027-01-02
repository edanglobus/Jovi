// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png, phone-new-job.png): the inside of a route
// that opens as a native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import type { ComponentProps, ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { BackWords } from "./BackWords";
import { OverKeyboard } from "./OverKeyboard";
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
  scrollRef?: ComponentProps<typeof ScrollView>["ref"];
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
  const content = (
    <>
      {/* Stays while the rest scrolls, so nothing slides under the sheet's handle. */}
      {/* `collapsable`: an iPhone's `formSheet` takes this view's height off what scrolls. */}
      <View
        collapsable={false}
        className={`gap-0.5 ${back} pb-3 ${isNew ? "px-5" : "px-4"}`}
        style={{ paddingTop: topInset + TOP }}
      >
        <Head {...{ title, mark, isSentence, titleEnd, subtitle, action, isForm }} />
      </View>
      {/* Nested: Android's sheet would take the drag. "handled": a button works at the first press while typing. */}
      <ScrollView
        ref={scrollRef}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        // The keyboard and the footer leave little room: a drag gives it back.
        keyboardDismissMode="on-drag"
        className={`flex-1 ${back}`}
        contentContainerStyle={{ paddingBottom: footer ? END : room }}
        // A field stays over the keyboard; with a footer `OverKeyboard` does it, and both would lift twice.
        automaticallyAdjustKeyboardInsets={!footer}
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
      </ScrollView>
    </>
  );
  if (!footer) return <View style={FILL}>{content}</View>;
  return (
    <OverKeyboard bottomInset={bottomInset}>
      {content}
      <View
        className={`gap-2 px-4 pt-3 ${isNew && isForm ? "border-t border-border-default bg-bg-card" : isNew ? "bg-bg-page" : "bg-bg-surface"}`}
        style={{ paddingBottom: room }}
      >
        {footer}
      </View>
    </OverKeyboard>
  );
}

function Head({
  title,
  mark,
  isSentence,
  titleEnd,
  subtitle,
  action,
  isForm,
}: {
  [Key in "title" | "mark" | "isSentence" | "titleEnd" | "subtitle" | "action" | "isForm"]:
    | SheetPageProps[Key]
    | undefined;
}) {
  const isNew = useNewGroups();
  const isOver = isNew && !isForm;
  return (
    <>
      {isOver && action ? <BackWords {...action} /> : null}
      {isNew && mark ? <View className="pt-4 pb-3">{mark}</View> : null}
      <View
        className={`flex-row items-center justify-between gap-x-4 ${action ? "" : "flex-wrap"}`}
      >
        <Text
          role="heading"
          className={`font-sans ${isNew && !isSentence ? "text-large-title" : "text-heading-2"} text-text-primary ${action ? "min-w-0 flex-1" : ""}`}
        >
          {title}
        </Text>
        {titleEnd ? (
          <Text className="font-sans text-body-small text-text-tertiary">{titleEnd}</Text>
        ) : null}
        {action && !isOver ? (
          <TextLink disabled={action.disabled ?? false} onPress={action.onPress}>
            {action.label}
          </TextLink>
        ) : null}
      </View>
      {subtitle ? (
        <Text className="font-sans text-body-small text-text-tertiary">{subtitle}</Text>
      ) : null}
    </>
  );
}
