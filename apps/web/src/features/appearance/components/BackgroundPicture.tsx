import { type BackgroundChoice, type Look, sceneOf, streetScene } from "@jovi/shared";
import { SmallMascotStreet, SmallScene } from "../../brand";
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
  const scene = sceneOf(background);
  return (
    <span className="look-picture">
      <span className="look-page" data-look={look} data-background={background}>
        {background === "street" ? (
          <SmallMascotStreet
            sky={streetScene({ look, hour: MORNING_HOUR, jobs: null }).sky}
            pose="wave"
          />
        ) : null}
        {scene ? <SmallScene scene={scene} look={look} share={PART_CLOSED} hasMascot /> : null}
        <PageLines />
      </span>
    </span>
  );
}
