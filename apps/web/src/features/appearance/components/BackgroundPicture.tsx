import { type BackgroundChoice, type Look, sceneOf, streetScene } from "@jovi/shared";
import { MascotStreet, Scene } from "../../brand";
import { useIsNewLook } from "../../new-look";
import { NEW_LOOK } from "./LookPicture";
import { PageLines } from "./PageLines";

/** The small street is the morning's: the one most people see first. */
const MORNING_HOUR = 9;
/** A day under way, so a small scene shows what changes with it. */
const PART_CLOSED = 0.5;

/** A small page on one background, in the look that is on now. */
export function BackgroundPicture({
  look,
  background,
}: {
  look: Look;
  background: BackgroundChoice;
}) {
  const isNewLook = useIsNewLook();
  const scene = sceneOf(background);
  return (
    <span className="look-picture">
      <span
        className="look-page"
        data-look={look}
        data-background={background}
        {...(isNewLook && background === "clean" && NEW_LOOK)}
      >
        {background === "street" ? (
          <MascotStreet
            sky={streetScene({ look, hour: MORNING_HOUR, jobs: null }).sky}
            pose="wave"
            size="narrow"
          />
        ) : null}
        {scene ? (
          <Scene scene={scene} look={look} share={PART_CLOSED} hasMascot size="narrow" />
        ) : null}
        <PageLines />
      </span>
    </span>
  );
}
