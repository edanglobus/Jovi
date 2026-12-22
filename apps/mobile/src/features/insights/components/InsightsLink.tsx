// Opens This month from the Money tab (B139). The screen picks the business; the API checks it.
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { insightsLink } from "../insights";

export function InsightsLink() {
  const signedIn = useSignedIn();
  const link = signedIn ? insightsLink(signedIn.businesses) : null;
  if (!link) return null;
  return (
    <Button variant="tinted" label={t("insights.open")} onPress={() => router.push(link.href)} />
  );
}
