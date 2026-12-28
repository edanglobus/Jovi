import { type SceneSize, type StreetScene, streetColors } from "@jovi/shared";
import { PagePicture } from "./PagePicture";
import { streetPictures } from "./street-pictures";

/** The houses' file. `lead`: the hill before the first house. */
const HOUSES = { width: 836, height: 134, lead: 86 };
/** The part a page shows: all of it, or on a phone the first houses with him. */
const SHOWS: Record<SceneSize, number> = { wide: 750, narrow: 330 };
const MASCOT = { start: 159, size: 108, ground: 0.94 };

/** The mascot's street, behind all of the box it is in. */
export function MascotStreet({ sky, pose, size }: StreetScene & { size: SceneSize }) {
  return (
    <PagePicture
      {...HOUSES}
      sky={streetColors[sky].sky}
      ground={streetColors[sky].ground}
      src={streetPictures[sky]}
      shows={SHOWS[size]}
      mascot={pose ? { pose, ...MASCOT } : null}
    />
  );
}
