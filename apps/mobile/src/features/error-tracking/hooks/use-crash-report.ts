import { useEffect } from "react";
import { reportError } from "../error-tracking";

/** For the page shown in place of a screen that crashed: reports it once, not at each drawing. */
export function useCrashReport(error: Error): void {
  useEffect(() => reportError(error), [error]);
}
