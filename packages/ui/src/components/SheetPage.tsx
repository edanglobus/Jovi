// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png, phone-new-job.png): the inside of a route
// that opens as a native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import { type ComponentProps, type ReactNode, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";
import { TextLink } from "./TextLink";

export type SheetPageProps = {
  title: string;
  /** A whole sentence as the title ("Mike gives you $834.75"): smaller, so it keeps to one line. */
  isSentence?: boolean;
  /** A short state across from the title ("Draft saved"). */
  titleEnd?: string | undefined;
  /** One line under the title. */
  subtitle?: string;
  /** A sentence under the title, in the size of the content. */
  lead?: string;
  /** Blue words across from the title (Cancel, Done). */
  action?: { label: string; onPress: () => void; disabled?: boolean };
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
  isSentence = false,
  titleEnd,
  subtitle,
  lead,
  action,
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
        <Head {...{ title, isSentence, titleEnd, subtitle, action }} />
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
          {lead ? <Text className="font-sans text-body text-text-secondary">{lead}</Text> : null}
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
        className={`gap-2 px-4 pt-3 ${isNew ? "bg-bg-page" : "bg-bg-surface"}`}
        style={{ paddingBottom: room }}
      >
        {footer}
      </View>
    </OverKeyboard>
  );
}

function Head({
  title,
  isSentence,
  titleEnd,
  subtitle,
  action,
}: {
  [Key in "title" | "isSentence" | "titleEnd" | "subtitle" | "action"]:
    | SheetPageProps[Key]
    | undefined;
}) {
  const isNew = useNewGroups();
  return (
    <>
      {isNew && action ? <WayBack {...action} /> : null}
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
        {action && !isNew ? (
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

/** The Servlex look: the way out stands over the big title ("Edit a job"). */
function WayBack({ label, onPress, disabled = false }: NonNullable<SheetPageProps["action"]>) {
  const { text } = useColors();
  return (
    <DimmingPressable
      role="button"
      disabled={disabled}
      aria-disabled={disabled}
      onPress={onPress}
      className="-ms-1 min-h-11 flex-row items-center gap-1 self-start pe-3"
    >
      <View aria-hidden>
        <Icon name="chevron-back" size={20} color={text.link} />
      </View>
      <Text className="font-sans text-body text-text-link">{label}</Text>
    </DimmingPressable>
  );
}

/** Lifts what is in it over an iPhone's keyboard; Android makes the window smaller itself. */
function OverKeyboard({ bottomInset, children }: { bottomInset: number; children: ReactNode }) {
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  return (
    <View style={FILL} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <KeyboardAvoidingView
        style={FILL}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // It counts from the window's top, but a sheet starts lower. The home bar's room is under the keyboard.
        keyboardVerticalOffset={window.height - height - bottomInset}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
