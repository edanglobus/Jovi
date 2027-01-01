import { DEFAULT_BACKGROUND_CHOICE } from "@jovi/shared";
import { showLook } from "@jovi/ui";
import { useLayoutEffect } from "react";
import { useBackgroundChoice, useLookChoice } from "./appearance-store";
import { useIsNewLook } from "./new-look";

/** Log in, the setup of a business and a join link come before anyone chooses a look (shape.md). */
export const isAlwaysLight = ({ path, screen }: { path: string; screen: string }): boolean =>
  path === "/join" || path === "/set-up" || screen === "welcome";

/** Turns the app to the phone's choices. `isLightPage`: log in and join are always light and clean. */
export function useLookOnPhone(isLightPage: boolean): void {
  const look = useLookChoice();
  const picked = useBackgroundChoice();
  // The new look has its own page color; a background the person picked stays (ADR 0028).
  const plain = useIsNewLook() ? "servlex" : DEFAULT_BACKGROUND_CHOICE;
  const background = picked === DEFAULT_BACKGROUND_CHOICE ? plain : picked;
  // Before the paint, so Dark never flashes light.
  useLayoutEffect(() => {
    showLook(isLightPage ? { look: "light", background: plain } : { look, background });
  }, [isLightPage, look, background, plain]);
}
