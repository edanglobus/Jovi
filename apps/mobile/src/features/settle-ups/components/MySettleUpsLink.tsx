// Opens My settle-ups from the Money tab (B317). Only for someone who sees only their own balance.
import { LegacyButton as Button } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { canOpenMySettleUps, mySettleUpsRoute } from "../my-settle-ups";

export function MySettleUpsLink() {
  const signedIn = useSignedIn();
  if (!signedIn || canOpenMySettleUps(signedIn.businesses) === null) return null;
  return (
    <Button
      variant="tinted"
      label={t("mySettleUps.open")}
      onPress={() => router.push(mySettleUpsRoute())}
    />
  );
}
