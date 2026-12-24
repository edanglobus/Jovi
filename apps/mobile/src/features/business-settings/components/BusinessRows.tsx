// Me's card of businesses (B476, design/v4/onboarding/phone-me.png): one row for each the person manages.
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { useSignedIn } from "../../auth";
import { useBusinessNames } from "../../shell";
import { businessRows } from "../business";

export function BusinessRows() {
  const signedIn = useSignedIn();
  const mine = useBusinessNames(signedIn?.userId ?? "", signedIn !== null);
  const rows = businessRows(signedIn?.businesses ?? {}, mine);
  if (rows.length === 0) return null;
  return (
    <GroupCard>
      {rows.map((row) => (
        <ListRow
          key={row.businessId}
          avatar={row.name}
          title={row.name}
          line={row.line}
          onPress={() => router.push(row.href)}
        />
      ))}
    </GroupCard>
  );
}
