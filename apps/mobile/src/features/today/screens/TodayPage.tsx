// Which Today shows (ADR 0028): the new look has its own for someone who runs a business (B899) and for a tech (B900).
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { boardBusinesses } from "../../board";
import { hasScheduleRow } from "../../my-schedule";
import { OwnerDayScreen } from "./OwnerDayScreen";
import { TechDayScreen } from "./TechDayScreen";
import { TodayScreen } from "./TodayScreen";

export function TodayPage() {
  const signedIn = useSignedIn();
  const isNewLook = useIsNewLook();
  if (!isNewLook || !signedIn) return <TodayScreen />;
  if (boardBusinesses(signedIn.businesses).length > 0)
    return <OwnerDayScreen signedIn={signedIn} />;
  // Someone in no business starts one or joins a team, on the page of before until its own row (B910).
  return hasScheduleRow(signedIn.businesses) ? (
    <TechDayScreen signedIn={signedIn} />
  ) : (
    <TodayScreen />
  );
}
