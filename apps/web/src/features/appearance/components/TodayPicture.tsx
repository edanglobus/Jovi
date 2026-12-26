import { dayShare, sceneOf, streetScene } from "@jovi/shared";
import { type ReactNode, useSyncExternalStore } from "react";
import { MascotStreet, Scene } from "../../brand";
import { getBackgroundStore, getLookStore } from "../look-store";

/** Around Today's header: the street or a scene behind it, when this browser's background has one (B673, B781). */
export function TodayPicture({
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
  const scene = sceneOf(background);
  if (scene) {
    return (
      <Scene
        scene={scene}
        look={look}
        share={dayShare(jobs)}
        hasMascot={!hasMascot && jobs !== null}
      >
        {children}
      </Scene>
    );
  }
  if (background !== "street") return children;
  // The device's own hour: the street is for the person, not for the business's day.
  const { sky, pose } = streetScene({ look, hour: now.getHours(), jobs });
  return (
    <MascotStreet sky={sky} pose={hasMascot ? null : pose}>
      {children}
    </MascotStreet>
  );
}
