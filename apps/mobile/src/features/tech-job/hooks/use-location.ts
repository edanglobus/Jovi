// The phone's location for each business the person works for (B802): off unless the business turned it on
// for them. Rules live in ../status-point.ts (locationFor) and ../location-answer.ts.
import { deviceStorage, useSignedIn } from "../../auth";
import { useBusinessNames } from "../../shell";
import { locationAnswers } from "../location-answer";
import { locationFor } from "../status-point";
import { phoneLocation } from "./phone-location";

export function useLocation() {
  const userId = useSignedIn()?.userId ?? "";
  // Not read yet, or the read failed: off.
  const names = useBusinessNames(userId, userId !== "");
  const businesses = (names ?? []).filter(({ locationOn }) => locationOn === true);
  const find = (businessId: string) => businesses.find(({ id }) => id === businessId);
  const answers = (businessId: string) => locationAnswers(deviceStorage, userId, businessId);
  return {
    /** The businesses that turned it on for the person. */
    businesses,
    isRead: names !== undefined,
    isOn: (businessId: string) => find(businessId) !== undefined,
    /** For the location page, which only shows when it is on. */
    nameOf: (businessId: string) => find(businessId)?.name ?? "",
    phoneFor: (businessId: string) =>
      locationFor(phoneLocation, find(businessId) !== undefined, answers(businessId).read),
    saveAnswer: (businessId: string, shares: boolean) => answers(businessId).save(shares),
  };
}
