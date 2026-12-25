// Phone PageSection (design/v4/onboarding/phone-me.png): gray words over a card.
import type { ReactNode } from "react";
import { Text, View } from "react-native";

export type PageSectionProps = {
  title: string;
  /** A GroupCard, and what belongs to it. */
  children: ReactNode;
};

export function PageSection({ title, children }: PageSectionProps) {
  return (
    <View className="gap-2">
      <Text role="heading" className="px-1 font-sans text-label font-[500] text-text-tertiary">
        {title}
      </Text>
      {children}
    </View>
  );
}
