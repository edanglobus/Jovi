// The "My schedule" row on Today, for someone who works jobs in a business (B138).
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { hasScheduleRow } from "../schedule";

export function MyScheduleLink() {
  const signedIn = useSignedIn();
  if (!signedIn || !hasScheduleRow(signedIn.businesses)) return null;
  return (
    <Button
      variant="tinted"
      label={t("mySchedule.open")}
      onPress={() => router.push("/my-schedule")}
    />
  );
}
