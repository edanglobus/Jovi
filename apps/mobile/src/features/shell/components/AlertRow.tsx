import { GroupCard, type IconName, ListRow } from "@jovi/ui";

type Props = { icon: IconName; title: string; line?: string };

/** A card with one thing to know, read out when it shows. */
export function AlertRow(row: Props) {
  return (
    <GroupCard role="alert">
      <ListRow {...row} />
    </GroupCard>
  );
}
