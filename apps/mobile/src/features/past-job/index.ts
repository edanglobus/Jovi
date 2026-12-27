// Door of the past-job feature (B314): the owner's read-only Past job screen with its close
// photo. Opened from History's Month detail (features/history), whose pure history.ts imports
// this door: the screen is required on first render so vitest never loads React Native here.
import { type ComponentProps, createElement } from "react";
import type * as Fix from "./screens/FixAmountScreen";
import type * as Screen from "./screens/PastJobScreen";

export { pastJobRoute } from "./routes";

export function PastJobScreen(props: ComponentProps<typeof Screen.PastJobScreen>) {
  const { PastJobScreen: screen } = require("./screens/PastJobScreen") as typeof Screen;
  return createElement(screen, props);
}

export function FixAmountScreen(props: ComponentProps<typeof Fix.FixAmountScreen>) {
  const { FixAmountScreen: screen } = require("./screens/FixAmountScreen") as typeof Fix;
  return createElement(screen, props);
}
