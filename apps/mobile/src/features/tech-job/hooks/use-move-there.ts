// A move pressed away from the job's page (Today): it goes as on the page (use-job-work.ts), and after On my way the
// directions open.
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import type { JobMove, NextStep } from "../../job-steps";
import { openDirections } from "../../map-apps";
import { sheetHandoff } from "../../shell";
import { closeRoute } from "../routes";
import { opensDirections } from "../tech-today";
import { useJobWork } from "./use-job-work";

export function useMoveThere({ businessId, jobId, address }: Omit<JobMove, "to">) {
  const { moveTo, moving, moved, location } = useJobWork(businessId, jobId, false);
  const [hasLinkFailed, setHasLinkFailed] = useState(false);
  // No app for the link (no maps or dialer): say so instead of failing quietly (errors.md).
  const open = (url: string) => {
    setHasLinkFailed(false);
    Linking.openURL(url).catch(() => setHasLinkFailed(true));
  };

  const goThere = useCallback(
    (to: string) => void openDirections(to, () => setHasLinkFailed(true)),
    [],
  );
  // The map question can't show while the location question over the page is still closing (sheetHandoff).
  const [handoff] = useState(() => sheetHandoff<string>(Platform.OS));
  const isCovered = useRef(false);
  if (location.view !== null) isCovered.current = true;
  const onDismiss = () => {
    isCovered.current = false;
    handoff.dismissed(goThere);
  };

  const pressed = useRef<NextStep["to"] | null>(null);
  useEffect(() => {
    const to = pressed.current;
    if (!moved || !to) return;
    pressed.current = null;
    if (address === null || !opensDirections(to, moved)) return;
    if (isCovered.current) handoff.hand(address, goThere);
    else goThere(address);
  }, [moved, address, handoff, goThere]);

  const onStep = (to: NextStep["to"]) => {
    if (to === "close") return router.push(closeRoute(businessId, jobId, "done"));
    pressed.current = to;
    moveTo(to);
  };
  /** For LocationQuestions. */
  const questions = { location, moving, onDismiss };
  return { onStep, open, moving, moved, hasLinkFailed, questions };
}
