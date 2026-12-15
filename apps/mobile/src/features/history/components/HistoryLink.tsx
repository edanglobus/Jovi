// Opens the current month's History from the Money tab (B27). Back goes to Money until the
// months list exists (B71).
import { Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { historyBusiness } from "../history";

/** "current": the screen asks the API for the business's current month. */
export const historyRoute = (month: string | "current" = "current") =>
  ({ pathname: "/history/[month]", params: { month } }) as const;

export function HistoryLink() {
  const signedIn = useSignedIn();
  if (!signedIn || historyBusiness(signedIn.businesses) === null) return null;
  return (
    <Button
      variant="tinted"
      label={t("history.open")}
      onPress={() => router.push(historyRoute())}
    />
  );
}
