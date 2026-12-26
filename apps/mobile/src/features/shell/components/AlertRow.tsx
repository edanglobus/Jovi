import { GroupCard, type IconName, ListRow } from "@jovi/ui";

type Props = {
  icon: IconName;
  title: string;
  line?: string;
  /** A screen reader stops once: title and line together. */
  accessible?: boolean;
};

/** A card with one thing to know, read out when it shows. */
export function AlertRow(row: Props) {
  return (
    <GroupCard role="alert">
      <ListRow {...row} />
    </GroupCard>
  );
}
