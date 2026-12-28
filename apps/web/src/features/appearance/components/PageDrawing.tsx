import { type BackgroundChoice, sceneOf, streetScene } from "@jovi/shared";
import { useSyncExternalStore } from "react";
import { MascotStreet, Scene } from "../../brand";
import { useNow } from "../../ui";
import { dayStore } from "../day-store";
import { getLookStore } from "../look-store";

export interface PageDrawingProps {
  background: BackgroundChoice;
  isPhone: boolean;
}

/** The drawing of this background, or nothing for one that is only a color. */
export function PageDrawing({ background, isPhone }: PageDrawingProps) {
  const lookStore = getLookStore();
  const look = useSyncExternalStore(lookStore.subscribe, lookStore.look);
  const { jobs, share } = useSyncExternalStore(dayStore.subscribe, dayStore.day);
  // The device's own hour: the street is for the person, not for the business's day.
  const hour = useNow().getHours();
  const size = isPhone ? "narrow" : "wide";
  const scene = sceneOf(background);
  if (scene) {
    return <Scene scene={scene} look={look} share={share} hasMascot={jobs !== null} size={size} />;
  }
  if (background !== "street") return null;
  return <MascotStreet {...streetScene({ look, hour, jobs })} size={size} />;
}
