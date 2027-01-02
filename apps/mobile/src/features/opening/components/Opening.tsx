// Over the whole app from its start until Today has something to show, so nobody looks at gray boxes. The app
// works under it from the first moment, so it never makes the opening longer.
// Spec: agent-os/specs/2027-01-02-0900-opening-the-app
import { type ReactNode, useEffect, useState } from "react";
import { useShellScreen } from "../../auth";
import { useIsDayReady } from "../ready";
import { useOpeningCopy } from "../use-opening-copy";
import { OpeningPage } from "./OpeningPage";

/** A server that is slow to answer doesn't hold people here: Today then shows what it has. */
const LONGEST_MS = 3_000;
/** As long as StartPage takes to fade. */
const LEAVING_MS = 220;

/** Any page but Today opens at once: a notice or a link was pressed. */
const isOnToday = (path: string) => path === "/" || path === "/today";

export function Opening({ path, children }: { path: string; children: ReactNode }) {
  const isCopyRead = useOpeningCopy();
  const isReady = useIsDayReady();
  const isSignedIn = useShellScreen() === "tabs";
  const [isGone, setIsGone] = useState(!isSignedIn);
  const [isLate, setIsLate] = useState(false);
  const canLeave = isReady || isLate || !isSignedIn || !isOnToday(path);
  // Once it starts to fade it never comes back: it would stand there unseen and take the presses.
  const [hasLeft, setHasLeft] = useState(false);
  if (canLeave && !hasLeft) setHasLeft(true);
  const isLeaving = canLeave || hasLeft;

  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), LONGEST_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!isLeaving || !isCopyRead) return;
    const timer = setTimeout(() => setIsGone(true), LEAVING_MS);
    return () => clearTimeout(timer);
  }, [isLeaving, isCopyRead]);

  return (
    <>
      {isCopyRead ? children : null}
      {isGone ? null : <OpeningPage isLeaving={isCopyRead && isLeaving} />}
    </>
  );
}
