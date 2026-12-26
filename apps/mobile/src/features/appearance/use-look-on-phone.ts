import { DEFAULT_BACKGROUND_CHOICE } from "@jovi/shared";
import { showLook } from "@jovi/ui";
import { useLayoutEffect } from "react";
import { useBackgroundChoice, useLookChoice } from "./appearance-store";

/** Log in, the first setup and a join link show before or beside anyone's own choice (shape.md). */
export const isAlwaysLight = ({ path, screen }: { path: string; screen: string }): boolean =>
  path === "/join" || screen === "welcome";

/** Turns the app to the phone's choices. `isLightPage`: log in and join are always light and clean. */
export function useLookOnPhone(isLightPage: boolean): void {
  const look = useLookChoice();
  const background = useBackgroundChoice();
  // Before the paint, so Dark never flashes light.
  useLayoutEffect(() => {
    showLook(
      isLightPage ? { look: "light", background: DEFAULT_BACKGROUND_CHOICE } : { look, background },
    );
  }, [isLightPage, look, background]);
}
