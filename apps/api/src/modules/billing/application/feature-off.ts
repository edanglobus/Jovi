import { featureOffError } from "@jovi/shared";
import { forbidden } from "../../../platform/errors";

/** The refusal of a route that is only for a paid feature the business doesn't have. */
export const featureOff = () => forbidden(featureOffError.code, "Your plan doesn't have this");
