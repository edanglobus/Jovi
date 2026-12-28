import { isNewLookOn, newLookSetting } from "@jovi/shared";
import { config } from "../../config";
import { useNewLookPick } from "./appearance-store";

const setting = newLookSetting(config);

/** Each person picks on their own phone, so Appearance has the switch. */
export const hasNewLookChoice = setting === "choice";

/** Which of its two pages a route shows (ADR 0028). */
export const useIsNewLook = (): boolean => isNewLookOn(setting, useNewLookPick());
