// Me: one row for each business that turned location on for the person (B802), with what they chose.
// A press opens the page to change it.
import { GroupCard, ListRow } from "@jovi/ui";
import { useQueries } from "@tanstack/react-query";
import { router, useIsFocused } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { useLocation } from "../hooks/use-location";
import { locationRoute } from "../routes";

export function LocationRows() {
  const userId = useSignedIn()?.userId ?? "";
  const { businesses, phoneFor } = useLocation();
  // The phone's own settings can change it too: read again each time Me is in front.
  const enabled = [useIsFocused(), useAppActive()].every(Boolean);
  const reads = useQueries({
    queries: businesses.map(({ id }) => ({
      queryKey: ["locationShared", userId, id],
      queryFn: async () => (await phoneFor(id).status()) === "granted",
      staleTime: 0,
      enabled,
    })),
  });
  if (businesses.length === 0) return null;
  return (
    <GroupCard>
      {businesses.map(({ id, name }, index) => (
        <ListRow
          key={id}
          title={t("techJob.location.row", { business: name })}
          value={t(reads[index]?.data ? "techJob.location.shared" : "techJob.location.notShared")}
          onPress={() => router.push(locationRoute(id))}
        />
      ))}
    </GroupCard>
  );
}
