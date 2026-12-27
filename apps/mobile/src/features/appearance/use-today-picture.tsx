import { dayShare, sceneOf, streetScene } from "@jovi/shared";
import { type TabPageProps, useLook } from "@jovi/ui";
import { useWindowDimensions } from "react-native";
import { MascotStreet, Scene, scenePlace, sceneRoom, streetPlace, streetRoom } from "../brand";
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
}): TabPageProps["backdrop"] {
  const { width } = useWindowDimensions();
  const background = useBackgroundChoice();
  const look = useLook();
  const scene = sceneOf(background);
  if (scene) {
    return (wordsEnd) => {
      const place = scenePlace(scene, width, wordsEnd);
      const picture = (
        <Scene
          scene={scene}
          look={look}
          share={dayShare(jobs)}
          hasMascot={!hasMascot && jobs !== null}
          place={place}
        />
      );
      return { picture, room: sceneRoom(place) };
    };
  }
  if (background !== "street") return undefined;
  const { sky, pose } = streetScene({ look, hour, jobs });
  return (wordsEnd) => {
    const place = streetPlace(width, wordsEnd);
    const picture = <MascotStreet sky={sky} pose={hasMascot ? null : pose} place={place} />;
    return { picture, room: streetRoom(place) };
  };
}
