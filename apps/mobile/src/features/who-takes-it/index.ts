// Door of the who-takes-it feature (B377): the "Who should take it?" sheet and the routes its Assign
// and Change (B786) buttons open. Plain .ts files use this door, so the screen is required on first render and
// vitest never loads React Native here.
import { type ComponentProps, createElement } from "react";
import type * as Toast from "./components/AssignedToast";
import type * as Give from "./components/GiveJobsSheet";
import type * as WhoCan from "./components/WhoCanTake";
import type * as Screen from "./screens/WhoTakesItScreen";

export { canOpenWhoTakesIt, changeTechRoute, isUnderway, whoTakesItRoute } from "./routes";

/** Over the tab bar: who a job was just sent to, with Change. */
export function AssignedToast() {
  const { AssignedToast: toast } = require("./components/AssignedToast") as typeof Toast;
  return createElement(toast);
}

/** One tech for several chosen jobs (B943). */
export function GiveJobsSheet(props: ComponentProps<typeof Give.GiveJobsSheet>) {
  const { GiveJobsSheet: sheet } = require("./components/GiveJobsSheet") as typeof Give;
  return createElement(sheet, props);
}

/** The same techs on the page of a job nobody has (B902), for who may give jobs (`canOpenWhoTakesIt`). */
export function WhoCanTake(props: ComponentProps<typeof WhoCan.WhoCanTake>) {
  const { WhoCanTake: part } = require("./components/WhoCanTake") as typeof WhoCan;
  return createElement(part, props);
}

export function WhoTakesItScreen(props: ComponentProps<typeof Screen.WhoTakesItScreen>) {
  const { WhoTakesItScreen: screen } = require("./screens/WhoTakesItScreen") as typeof Screen;
  return createElement(screen, props);
}
