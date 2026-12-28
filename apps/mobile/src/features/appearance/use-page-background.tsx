import { sceneOf, sceneSkies, streetColors, streetScene } from "@jovi/shared";
import { type TabPageProps, TopFade, useColors, useLook } from "@jovi/ui";
import { useSyncExternalStore } from "react";
import { useWindowDimensions } from "react-native";
import { MascotStreet, Scene } from "../brand";
import { useBackgroundChoice } from "./appearance-store";
import { dayStore } from "./day-store";

/** From this width on, as a tablet has, the drawing is the web's wide one. */
const WIDE = 600;

type PageBackground = NonNullable<TabPageProps["background"]> & {
  /** More than a color: the page leaves room for it to be seen. */
  isDrawn: boolean;
};

/** What this phone's background has behind a tab. Clean has none. */
export function usePageBackground({
  isToday,
  foot,
}: {
  /** The mascot stands on Today only. Every tab stays open, so the store alone can't say it. */
  isToday: boolean;
  /** The px from the ground to the screen's end. */
  foot: number;
}): PageBackground | undefined {
  const background = useBackgroundChoice();
  const look = useLook();
  const { bg } = useColors();
  const { width } = useWindowDimensions();
  const day = useSyncExternalStore(dayStore.subscribe, dayStore.day, dayStore.day);
  if (background === "clean") return undefined;
  const jobs = isToday ? day.jobs : null;
  const scene = sceneOf(background);
  if (scene) {
    const picture = (
      <Scene
        scene={scene}
        look={look}
        share={day.share}
        hasMascot={jobs !== null}
        size={width < WIDE ? "narrow" : "wide"}
        foot={foot}
      />
    );
    return { picture, top: sceneSkies[scene][look][0], isDrawn: true };
  }
  if (background === "street") {
    // Read at each draw: the phone may travel, and Today draws again at the front.
    const street = streetScene({ look, hour: new Date().getHours(), jobs });
    const picture = <MascotStreet {...street} foot={foot} />;
    return { picture, top: streetColors[street.sky].sky[0], isDrawn: true };
  }
  const picture = <TopFade from={bg.top} to={bg.page} height="100%" />;
  return { picture, top: bg.top, isDrawn: false };
}
