import { addressSearchOffError, featureOffError } from "@jovi/shared";
import { AppError, forbidden } from "../../../platform/errors";

/** The refusal of a route that is only for a paid feature the business doesn't have. */
export const featureOff = () => forbidden(featureOffError.code, "Your plan doesn't have this");

/** Address search is on but refused for now. Anyone who types an address reads it, a tech too, so it
 * never says why. `reported`: it is what the plan asked for, not a fault to alert on. */
export const addressSearchOff = () =>
  new AppError({
    kind: "unavailable",
    code: addressSearchOffError.code,
    message: "Suggestions are off right now",
    showMessage: true,
    reported: true,
  });
