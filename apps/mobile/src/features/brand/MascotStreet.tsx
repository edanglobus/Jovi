// The mascot on his street, behind a page (B676, design/v4/backgrounds/phone-street-*.png).
// It knows no background, look, job or clock: `features/appearance` says what to show.
import { type StreetScene, streetColors } from "@jovi/shared";
import { PagePicture } from "./PagePicture";
import { STREET, StreetHouses } from "./Street";

/** Between the second house and the third, on the grass before them. */
const MASCOT = { start: 147, size: 92, ground: 1 };

export function MascotStreet({ sky, pose, foot }: StreetScene & { foot: number }) {
  return (
    <PagePicture
      {...STREET}
      sky={streetColors[sky].sky}
      ground={streetColors[sky].ground}
      foot={foot}
      drawing={<StreetHouses sky={sky} />}
      lead={0}
      shows={STREET.width}
      mascot={pose ? { pose, ...MASCOT } : null}
    />
  );
}
