import { GroupCard, ListRow, type ListRowProps } from "@jovi/ui";
import { t } from "../../../i18n";

type Props = { row: ListRowProps; isFirst: boolean; isLast: boolean };

/** One customer as its own part of the one card, so a long list draws only the rows near the screen. */
export function CustomerPart({ row, isFirst, isLast }: Props) {
  return (
    <GroupCard
      {...(isFirst && { title: t("customers.newest") })}
      style={[isFirst ? null : JOINS_ABOVE, isLast ? null : JOINS_BELOW]}
    >
      <ListRow {...row} />
    </GroupCard>
  );
}

// The part's own top border is the line between two rows.
const JOINS_ABOVE = { borderTopStartRadius: 0, borderTopEndRadius: 0 };
const JOINS_BELOW = { borderBottomStartRadius: 0, borderBottomEndRadius: 0, borderBottomWidth: 0 };
