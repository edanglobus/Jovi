// New job / Business row: the business this job is for; it opens the sheet when there are others.
// Words come from ../business.ts.
import { GroupCard, ListRow } from "@jovi/ui";
import type { BusinessRowView } from "../business";

export function BusinessRow({ row, onPress }: { row: BusinessRowView; onPress: () => void }) {
  return (
    <GroupCard>
      <ListRow
        title={row.name ?? row.hint}
        {...(row.name && { line: row.hint })}
        {...(row.opensSheet && { onPress })}
      />
    </GroupCard>
  );
}
