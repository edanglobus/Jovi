// Phone EmptyState (design/v4/bax/phone-no-jobs.png, phone-no-internet.png), the web's twin: a
// page with nothing to show. A big picture, a title, a line or two, and at most one button.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useWordsBack } from "../on-picture";

export type EmptyStateProps = {
  /** Decoration: silent, so the words must say it all. */
  picture: ReactNode;
  title: string;
  /** One or two short lines. */
  body?: string;
  /** The one Button. */
  children?: ReactNode;
};

export function EmptyState({ picture, title, body, children }: EmptyStateProps) {
  const back = useWordsBack();
  return (
    <View
      className="items-center gap-2 px-4 py-6"
      style={back && { backgroundColor: back.backgroundColor, borderRadius: 24 }}
    >
      <View aria-hidden>{picture}</View>
      <Text role="heading" className="text-center font-sans text-heading-1 text-text-primary">
        {title}
      </Text>
      {body ? (
        <Text className="max-w-[320px] text-center font-sans text-body text-text-secondary">
          {body}
        </Text>
      ) : null}
      {children ? <View className="mt-4">{children}</View> : null}
    </View>
  );
}
