// Opens Settle-ups from the owner's Money tab (B194). Only for someone who sees every balance.
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { canOpenSettleUps, settleUpsRoute } from "../settle-ups";

export function SettleUpsLink() {
  const signedIn = useSignedIn();
  if (!signedIn || canOpenSettleUps(signedIn.businesses) === null) return null;
  return (
    <Button
      variant="tinted"
      label={t("settleUps.open")}
      onPress={() => router.push(settleUpsRoute())}
    />
  );
}
