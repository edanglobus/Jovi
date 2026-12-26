// The mascot on his street, behind the title of Today (B676, design/v4/backgrounds/phone-street-*.png).
// It knows no background, look, job or clock: `features/appearance` says what to show.
import type { StreetScene } from "@jovi/shared";
import { useColors } from "@jovi/ui";
import { useWindowDimensions, View } from "react-native";
import { Mascot } from "./Mascot";
import { FILL, HILL, StreetGround, StreetHouses, StreetSky } from "./Street";
import { MASCOT_FROM, MASCOT_SIZE, streetRoom } from "./street-room";

export function MascotStreet({
  sky,
  pose,
  wordsEnd,
}: StreetScene & {
  /** Where the title's words end; null: not measured yet. */
  wordsEnd: number | null;
}) {
  const { bg } = useColors();
  const { width } = useWindowDimensions();
  const start = streetRoom({ pageWidth: width, wordsEnd });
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
