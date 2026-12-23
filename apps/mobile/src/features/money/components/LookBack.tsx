// "Look back" (design v4 phone-money): the ways to months and settle-ups that are over. Each feature
// says if and how its row shows.
import type { BusinessActions } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { historyLookBack } from "../../history";
import { insightsLookBack, myMonthLookBack } from "../../insights";
import { mySettleUpsLookBack, settleUpsLookBack } from "../../settle-ups";

export function LookBack({ businesses }: { businesses: BusinessActions }) {
  const router = useRouter();
  const rows = [
    insightsLookBack(businesses),
    myMonthLookBack(businesses),
    historyLookBack(businesses),
    settleUpsLookBack(businesses),
    mySettleUpsLookBack(businesses),
  ].filter((row) => row !== null);
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("money.lookBack")}>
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
