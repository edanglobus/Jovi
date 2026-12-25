// Phone CardPart (design/v4/calendar-customers/phone-customers.png): one row of a GroupCard as its own item of
// a list, so a long list draws only the rows near the screen. Together they look like one card.
import type { ReactNode } from "react";
import { GroupCard } from "./GroupCard";

export type CardPartProps = {
  /** The card's title: on the first part only. */
  title?: string | undefined;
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

export function CardPart({ title, count, isFirst, isLast, children }: CardPartProps) {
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
