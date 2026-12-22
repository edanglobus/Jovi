// Opens the months archive (History) from the Money tab (B27, B71).
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { historyLinkRoute } from "../archive";
import { historyBusiness } from "../history";

export function HistoryLink() {
  const signedIn = useSignedIn();
  if (!signedIn || historyBusiness(signedIn.businesses) === null) return null;
  return (
    <Button
      variant="tinted"
      label={t("history.open")}
      onPress={() => router.push(historyLinkRoute())}
    />
  );
}
