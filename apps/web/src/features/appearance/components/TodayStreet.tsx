import { streetScene } from "@jovi/shared";
import { type ReactNode, useSyncExternalStore } from "react";
import { MascotStreet } from "../../brand";
import { getBackgroundStore, getLookStore } from "../look-store";

/** Around Today's header: the street behind it when that is this browser's background (B673). */
export function TodayStreet({
  now,
  jobs,
  hasMascot,
  children,
}: {
  now: Date;
  /** Jobs of the day still to do, and done or canceled. Null while not known: no mascot. */
  jobs: { toDo: number; closed: number } | null;
  /** The mascot already shows, or may soon, somewhere on Today: never two. */
  hasMascot: boolean;
  children: ReactNode;
}) {
  const backgroundStore = getBackgroundStore();
  const lookStore = getLookStore();
  const background = useSyncExternalStore(backgroundStore.subscribe, backgroundStore.choice);
  const look = useSyncExternalStore(lookStore.subscribe, lookStore.look);
  if (background !== "street") return children;
  // The device's own hour: the street is for the person, not for the business's day.
  const { sky, pose } = streetScene({ look, hour: now.getHours(), jobs });
  return (
    <MascotStreet sky={sky} pose={hasMascot ? null : pose}>
      {children}
    </MascotStreet>
  );
}
