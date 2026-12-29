// "Look back" (design v4 phone-money): the ways to months and settle-ups that are over. Each feature
// says if and how its row shows.
import type { BusinessActions } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { lookBackRows } from "../look-back";

export function LookBack({
  businesses,
  isTech = false,
  hasTitle = true,
}: {
  businesses: BusinessActions;
  isTech?: boolean;
  /** Off under a tab that says it. */
  hasTitle?: boolean;
}) {
  const router = useRouter();
  const rows = lookBackRows(businesses, isTech);
  if (rows.length === 0) return null;
  return (
    <GroupCard {...(hasTitle && { title: t("money.lookBack") })}>
      {rows.map((row) => (
        <ListRow
          key={row.id}
          icon={row.icon}
          title={row.title}
          line={row.line}
          onPress={() => router.push(row.href)}
        />
      ))}
    </GroupCard>
  );
}
