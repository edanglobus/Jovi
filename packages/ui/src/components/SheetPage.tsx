// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png): the inside of a route that opens as a
// native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { TextLink } from "./TextLink";

export type SheetPageProps = {
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** A sentence under the title, in the size of the content. */
  lead?: string;
  /** Blue words across from the title (Cancel, Done). */
  action?: { label: string; onPress: () => void; disabled?: boolean };
  children: ReactNode;
  /** A calm line under the content. */
  note?: string;
  /** Room of the phone's home bar, from the app's safe area. */
  bottomInset: number;
};

const END = 16;

export function SheetPage({
  title,
  subtitle,
  lead,
  action,
  children,
  note,
  bottomInset,
}: SheetPageProps) {
  return (
    <ScrollView
      className="flex-1 bg-bg-surface"
      contentContainerStyle={{ paddingBottom: bottomInset + END }}
      // A field stays over the keyboard, and one press on a button is enough while it is open.
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-4 px-4 pt-6">
        <View className="gap-0.5">
          {action ? (
            <View className="flex-row items-center justify-between gap-4">
              <Title grow>{title}</Title>
              <TextLink disabled={action.disabled ?? false} onPress={action.onPress}>
                {action.label}
              </TextLink>
            </View>
          ) : (
            <Title>{title}</Title>
          )}
          {subtitle ? (
            <Text className="font-sans text-body-small text-text-tertiary">{subtitle}</Text>
          ) : null}
        </View>
        {lead ? <Text className="font-sans text-body text-text-secondary">{lead}</Text> : null}
        {children}
        {note ? <Text className="font-sans text-body-small text-text-tertiary">{note}</Text> : null}
      </View>
    </ScrollView>
  );
}

function Title({ children, grow = false }: { children: string; grow?: boolean }) {
  return (
    <Text
      role="heading"
      className={`font-sans text-heading-2 text-text-primary ${grow ? "min-w-0 flex-1" : ""}`}
    >
      {children}
    </Text>
  );
}
