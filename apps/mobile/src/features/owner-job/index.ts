// Door of the owner-job feature (B187): the owner's Owner job screen for one open job, with the
// Tech share sheet. Opened from the Jobs tab (features/search), whose pure search.ts imports this
// door (B316): the screens are required on first render so vitest never loads React Native here.

import { type ComponentProps, createElement } from "react";
import type * as CloseScreen from "./screens/OwnerJobCloseScreen";
import type * as EditScreen from "./screens/OwnerJobEditScreen";
import type * as Screen from "./screens/OwnerJobScreen";

// B273: Edit job (time and length); B311: its button on Owner job and the job type sheet.
export type { OwnParts, OwnStep } from "./own-work";
export { ownerJobCloseRoute, ownerJobEditRoute, ownerJobRoute } from "./routes";

export function OwnerJobScreen(props: ComponentProps<typeof Screen.OwnerJobScreen>) {
  const { OwnerJobScreen: screen } = require("./screens/OwnerJobScreen") as typeof Screen;
  return createElement(screen, props);
}

export function OwnerJobEditScreen(props: ComponentProps<typeof EditScreen.OwnerJobEditScreen>) {
  const { OwnerJobEditScreen: screen } =
    require("./screens/OwnerJobEditScreen") as typeof EditScreen;
  return createElement(screen, props);
}

export function OwnerJobCloseScreen(props: ComponentProps<typeof CloseScreen.OwnerJobCloseScreen>) {
  const { OwnerJobCloseScreen: screen } =
    require("./screens/OwnerJobCloseScreen") as typeof CloseScreen;
  return createElement(screen, props);
}
