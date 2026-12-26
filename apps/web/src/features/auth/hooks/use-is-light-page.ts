import { isLightPage } from "../auth-gate";
import { usePagePath } from "./use-page-path";
import { useWebPage } from "./use-session";

/** The page on screen stays light, whatever look the person picked (B672). */
export const useIsLightPage = (): boolean => isLightPage(useWebPage(), usePagePath());
