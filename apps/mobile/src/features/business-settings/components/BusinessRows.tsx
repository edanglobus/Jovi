// Me's card of businesses (B476, design/v4/onboarding/phone-me.png): one row for each the person manages.
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { useBusinessNames } from "../../shell";
import { businessRows } from "../business";

export function BusinessRows() {
  const isNewLook = useIsNewLook();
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
          line={isNewLook ? t("businessSettings.look.line") : row.line}
          onPress={() => router.push(row.href)}
        />
      ))}
    </GroupCard>
  );
}
