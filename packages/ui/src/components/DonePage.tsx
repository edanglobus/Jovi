// Phone DonePage (design/v4/bax/phone-job-closed.png): something is done. A picture, a big title, the
// numbers, and the one button to go on.
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";

export type DonePageProps = {
  /** Decoration: silent, so the words must say it all. */
  picture: ReactNode;
  title: string;
  /** Under the title, e.g. which job. */
  subtitle?: string;
  children: ReactNode;
  /** The main button: in sight at once, nothing waits for the picture. */
  footer: ReactNode;
  /** Room of the phone's clock, on a route that fills the screen. */
  topInset?: number;
  /** Room of the phone's home bar, from the app's safe area. */
  bottomInset: number;
};

const END = 16;
const TOP = 32;

export function DonePage({
  picture,
  title,
  subtitle,
  children,
  footer,
  topInset = 0,
  bottomInset,
}: DonePageProps) {
  return (
    <View className="flex-1 bg-bg-page">
      <ScrollView nestedScrollEnabled className="flex-1">
        <View className="gap-4 px-4 pb-4" style={{ paddingTop: topInset + TOP }}>
          <View className="items-center gap-1">
            <View aria-hidden>{picture}</View>
            <Text role="heading" className="text-center font-sans text-display text-text-primary">
              {title}
            </Text>
            {subtitle ? (
              <Text className="text-center font-sans text-body text-text-tertiary">{subtitle}</Text>
            ) : null}
          </View>
          {children}
        </View>
      </ScrollView>
      <View className="px-4 pt-3" style={{ paddingBottom: bottomInset + END }}>
        {footer}
      </View>
    </View>
  );
}
