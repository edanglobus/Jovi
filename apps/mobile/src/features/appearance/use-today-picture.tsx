import { dayShare, sceneOf, streetScene } from "@jovi/shared";
import { useLook } from "@jovi/ui";
import type { ReactNode } from "react";
import { MascotStreet, Scene } from "../brand";
import { useBackgroundChoice } from "./appearance-store";

/** What Today draws behind its title: the street or a scene when this phone's background has one. */
export function useTodayPicture({
  hour,
  jobs,
  hasMascot,
}: {
  /** The phone's own, 0 to 23. */
  hour: number;
  /** The day's jobs still to do, and done or canceled. Null while not known: no mascot. */
  jobs: { toDo: number; closed: number } | null;
  /** The mascot already shows, or may soon, somewhere on Today: never two. */
  hasMascot: boolean;
}): ((wordsEnd: number | null) => ReactNode) | undefined {
  const background = useBackgroundChoice();
  const look = useLook();
  const scene = sceneOf(background);
  if (scene) {
    return (wordsEnd) => (
      <Scene
        scene={scene}
        look={look}
        share={dayShare(jobs)}
        hasMascot={!hasMascot && jobs !== null}
        wordsEnd={wordsEnd}
      />
    );
  }
  if (background !== "street") return undefined;
  const { sky, pose } = streetScene({ look, hour, jobs });
  return (wordsEnd) => (
    <MascotStreet sky={sky} pose={hasMascot ? null : pose} wordsEnd={wordsEnd} />
  );
}
