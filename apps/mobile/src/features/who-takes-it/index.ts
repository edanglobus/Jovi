// Door of the who-takes-it feature (B377): the "Who should take it?" sheet and the routes its Assign
// and Change (B770) buttons open. Plain .ts files use this door, so the screen is required on first render and
// vitest never loads React Native here.
import { type ComponentProps, createElement } from "react";
import type * as Screen from "./screens/WhoTakesItScreen";

export { changeTechRoute, whoTakesItRoute } from "./routes";

export function WhoTakesItScreen(props: ComponentProps<typeof Screen.WhoTakesItScreen>) {
  const { WhoTakesItScreen: screen } = require("./screens/WhoTakesItScreen") as typeof Screen;
  return createElement(screen, props);
}
