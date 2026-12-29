// Phone CardPart (design/v4/calendar-customers/phone-customers.png): one row of a GroupCard as its own item of
// a list, so a long list draws only the rows near the screen. Together they look like one card.
import type { StepColor } from "@jovi/shared";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useNewGroups } from "../group-look";
import { GroupCard } from "./GroupCard";
import { GroupTitle } from "./GroupTitle";

export type CardPartProps = {
  /** The card's title: on the first part only. */
  title?: string | undefined;
  /** On a page of the Servlex look the title has the color of its step ("Coming up", blue). */
  titleStep?: StepColor | undefined;
  /** At the end of the title's band, as in GroupCard. */
  count?: string | undefined;
  isFirst: boolean;
  isLast: boolean;
  /** One ListRow. */
  children: ReactNode;
};

// The part's own top border is the line between two rows.
const JOINS_ABOVE = { borderTopStartRadius: 0, borderTopEndRadius: 0 };
const JOINS_BELOW = { borderBottomStartRadius: 0, borderBottomEndRadius: 0, borderBottomWidth: 0 };

/** On a page of the Servlex look: the title over the card, and a line as wide as the words. */
function OpenPart({ title, titleStep, count, isFirst, isLast, children }: CardPartProps) {
  const joins = [isFirst ? null : JOINS_ABOVE, isLast ? null : JOINS_BELOW];
  return (
    <View className="gap-2">
      {title ? <GroupTitle title={title} color={titleStep} end={count} /> : null}
      <View style={joins} className="overflow-hidden rounded-sheet bg-bg-card">
        {isFirst ? null : <View className="mx-4 border-t border-border-default" />}
        {children}
      </View>
    </View>
  );
}

export function CardPart(props: CardPartProps) {
  const { title, count, isFirst, isLast, children } = props;
  if (useNewGroups()) return <OpenPart {...props} />;
  return (
    <GroupCard
      {...(title && { title })}
      {...(count && { count })}
      style={[isFirst ? null : JOINS_ABOVE, isLast ? null : JOINS_BELOW]}
    >
      {children}
    </GroupCard>
  );
}
