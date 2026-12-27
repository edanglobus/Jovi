// The mascot on his street, behind the title of Today (B676, design/v4/backgrounds/phone-street-*.png).
// It knows no background, look, job or clock: `features/appearance` says what to show.
import type { StreetScene } from "@jovi/shared";
import { useColors } from "@jovi/ui";
import { useWindowDimensions, View } from "react-native";
import { Mascot } from "./Mascot";
import { type PicturePlace, pictureRoom, roomUnder } from "./picture-room";
import { FILL, HILL, StreetGround, StreetHouses, StreetSky } from "./Street";

/** From the first house to the street's end, so its last house stands at the screen's end. */
const STREET = 184;
/** The mascot's place, from the first house. */
const MASCOT_FROM = 60;
const MASCOT_SIZE = 92;
/** From the ground to the top of the sun and of him; only a few stars are higher. */
const STREET_HEIGHT = 110;

export const streetPlace = (pageWidth: number, wordsEnd: number | null) =>
  pictureRoom({
    width: STREET,
    needs: MASCOT_FROM + MASCOT_SIZE,
    under: STREET,
    pageWidth,
    wordsEnd,
  });

export const streetRoom = (place: PicturePlace | null) => roomUnder(place, STREET_HEIGHT);

export function MascotStreet({
  sky,
  pose,
  place,
}: StreetScene & {
  /** From `streetPlace`; null: the words are not measured yet. */
  place: PicturePlace | null;
}) {
  const { bg } = useColors();
  const { width } = useWindowDimensions();
  // Under the words it ends at the screen's end, as designed.
  const start = place?.isUnder ? width - STREET : (place?.start ?? null);
  return (
    <>
      <StreetGround sky={sky} page={bg.page} />
      <View style={{ ...FILL, overflow: "hidden" }}>
        <StreetSky sky={sky} />
        {start === null ? null : (
          <View style={{ position: "absolute", bottom: 0, start: start - HILL }}>
            <StreetHouses sky={sky} />
          </View>
        )}
        {start === null || pose === null ? null : (
          <View style={{ position: "absolute", bottom: 0, start: start + MASCOT_FROM }}>
            <Mascot pose={pose} size={MASCOT_SIZE} />
          </View>
        )}
      </View>
    </>
  );
}

/** The same street in the small page of Appearance: a quarter of the size, and he is a little larger. */
export function SmallMascotStreet({ sky, pose }: Pick<StreetScene, "sky"> & { pose: "wave" }) {
  return (
    <View style={{ height: "35%", overflow: "hidden" }}>
      <StreetSky sky={sky} />
      <View style={{ position: "absolute", bottom: 0, end: 0 }}>
        <StreetHouses sky={sky} scale={0.25} />
      </View>
      <View style={{ position: "absolute", bottom: 0, end: 6 }}>
        <Mascot pose={pose} size={36} />
      </View>
    </View>
  );
}
