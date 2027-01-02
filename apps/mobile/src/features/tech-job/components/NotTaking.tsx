// On Today only while someone takes no jobs (B997), so nobody forgets it. The switch itself is in Settings.
import { JobRow, StepGroup } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import type { useTakingSwitches } from "../hooks/use-taking-jobs";

export function NotTaking({ rows }: { rows: ReturnType<typeof useTakingSwitches> }) {
  const off = rows.filter(({ on }) => !on);
  if (off.length === 0) return null;
  return (
    <StepGroup>
      {off.map(({ businessId, offTitle }) => (
        <JobRow
          key={businessId}
          title={offTitle}
          line={t("techDay.offRow")}
          onPress={() => router.push("/me")}
        />
      ))}
    </StepGroup>
  );
}
