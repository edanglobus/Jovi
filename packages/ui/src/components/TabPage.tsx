// Phone TabPage (design/v4/ux-review/phone-money.png): a tab's large title on the page color, with
// its content under it. The title stays while the content scrolls.
import type { ReactNode } from "react";
import { Text, View } from "react-native";

export type TabPageProps = {
  title: string;
  /** One line under the title. */
  subtitle?: string;
  /** Before the title (the logo). */
  start?: ReactNode;
  /** After it (a button). */
  end?: ReactNode;
  /** Room the phone's status bar takes, from the app's safe area. */
  topInset: number;
  children: ReactNode;
};

export function TabPage({ title, subtitle, start, end, topInset, children }: TabPageProps) {
  return (
    <View className="flex-1 bg-bg-page" style={{ paddingTop: topInset }}>
      <View className="px-5 pt-1 pb-3.5">
        <View className="min-h-11 flex-row items-center gap-3">
          {start}
          <Text
            role="heading"
            className="min-w-0 flex-1 font-sans text-large-title text-text-primary"
          >
            {title}
          </Text>
          {end}
        </View>
        {subtitle ? (
          <Text className="font-sans text-body text-text-tertiary">{subtitle}</Text>
        ) : null}
      </View>
      <View className="min-h-0 flex-1 gap-4 px-4">{children}</View>
    </View>
  );
}
