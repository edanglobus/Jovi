import { type BackgroundChoice, type Look, streetScene } from "@jovi/shared";
import { SmallMascotStreet } from "../../brand";
import { PageLines } from "./PageLines";

/** The small street is the morning's: the one most people see first. */
const MORNING_HOUR = 9;

/** A small page on one background, in the look that is on now. */
export function BackgroundPicture({
  look,
  background,
}: {
  look: Look;
  background: BackgroundChoice;
}) {
  return (
    <span className="look-picture">
      <span className="look-page" data-look={look} data-background={background}>
        {background === "street" ? (
          <SmallMascotStreet
            sky={streetScene({ look, hour: MORNING_HOUR, jobs: null }).sky}
            pose="wave"
          />
        ) : null}
        <PageLines />
      </span>
    </span>
  );
}
