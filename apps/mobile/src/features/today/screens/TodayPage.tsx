// Which Today shows (ADR 0028): the new look has its own for someone who runs a business (B899).
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { boardBusinesses } from "../../board";
import { OwnerDayScreen } from "./OwnerDayScreen";
import { TodayScreen } from "./TodayScreen";

export function TodayPage() {
  const signedIn = useSignedIn();
  const isNewLook = useIsNewLook();
  return isNewLook && signedIn && boardBusinesses(signedIn.businesses).length > 0 ? (
    <OwnerDayScreen signedIn={signedIn} />
  ) : (
    <TodayScreen />
  );
}
