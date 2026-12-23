// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png): the inside of a route that opens as a
// native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";

export type SheetPageProps = {
  title: string;
  /** One line under the title. */
  subtitle?: string;
  children: ReactNode;
  /** A calm line under the content. */
  note?: string;
  /** Room of the phone's home bar, from the app's safe area. */
  bottomInset: number;
};

const END = 16;

export function SheetPage({ title, subtitle, children, note, bottomInset }: SheetPageProps) {
  return (
    <ScrollView
      className="flex-1 bg-bg-surface"
      contentContainerStyle={{ paddingBottom: bottomInset + END }}
    >
      <View className="gap-4 px-4 pt-6">
        <View className="gap-0.5">
          <Text role="heading" className="font-sans text-heading-2 text-text-primary">
            {title}
          </Text>
          {subtitle ? (
            <Text className="font-sans text-body-small text-text-tertiary">{subtitle}</Text>
          ) : null}
        </View>
        {children}
        {note ? <Text className="font-sans text-body-small text-text-tertiary">{note}</Text> : null}
      </View>
    </ScrollView>
  );
}
