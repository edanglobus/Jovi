// The drawn scenes behind the title of Today (B782, design/v4/backgrounds/more). The drawings are the web's
// too: @jovi/tokens. It knows no background, day or job: `features/appearance` says what to show.
import {
  drawScene,
  type Look,
  type Scene as SceneName,
  type SceneSize,
  sceneBox,
  sceneMascots,
  sceneNeeds,
  sceneSkies,
} from "@jovi/shared";
import { TopFade, useColors } from "@jovi/ui";
import { useMemo } from "react";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Mascot } from "./Mascot";
import { type PicturePlace, pictureRoom, roomUnder } from "./picture-room";
import { FILL } from "./Street";

const { width: WIDTH, lead: LEAD } = sceneBox("narrow");
/** Of the size on Today, in the small page of Appearance. */
const SMALL = 0.25;

interface SceneToShow {
  scene: SceneName;
  look: Look;
  /** The part of the day's jobs that is closed, 0 to 1. */
  share: number;
  /** He may stand in it. Only some scenes have him. */
  hasMascot: boolean;
}

/** Beside the title's words the phone's drawing; under them the web's, which is as wide as the screen. */
export const scenePlace = (scene: SceneName, pageWidth: number, wordsEnd: number | null) =>
  pictureRoom({
    width: WIDTH - LEAD,
    needs: sceneNeeds[scene].narrow,
    under: sceneNeeds[scene].wide,
    pageWidth,
    wordsEnd,
  });

export const sceneRoom = (place: PicturePlace | null) => roomUnder(place, sceneBox("wide").height);

export function Scene({
  place,
  ...scene
}: SceneToShow & {
  /** From `scenePlace`; null: the words are not measured yet. */
  place: PicturePlace | null;
}) {
  const { bg } = useColors();
  const [top, bottom] = sceneSkies[scene.scene][scene.look];
  return (
    <>
      <View style={{ position: "absolute", top: "100%", start: 0, end: 0, height: 150 }}>
        <TopFade from={bottom} to={bg.page} height="100%" />
      </View>
      <View style={{ ...FILL, overflow: "hidden" }}>
        <TopFade from={top} to={bottom} height="100%" />
        {place?.isUnder ? (
          <View
            style={{
              position: "absolute",
              bottom: 0,
              start: -sceneBox("wide").lead * place.scale,
            }}
          >
            <Drawing {...scene} size="wide" scale={place.scale} />
          </View>
        ) : null}
        {place?.isUnder === false ? (
          <View style={{ position: "absolute", bottom: 0, start: place.start - LEAD }}>
            <Drawing {...scene} />
          </View>
        ) : null}
      </View>
    </>
  );
}

/** The same scene in the small page of Appearance. */
export function SmallScene(scene: SceneToShow) {
  const [top, bottom] = sceneSkies[scene.scene][scene.look];
  return (
    <View style={{ height: "35%", overflow: "hidden" }}>
      <TopFade from={top} to={bottom} height="100%" />
      <View style={{ position: "absolute", bottom: 0, end: 0 }}>
        <Drawing {...scene} scale={SMALL} />
      </View>
    </View>
  );
}

function Drawing({
  scene,
  look,
  share,
  hasMascot,
  size = "narrow",
  scale = 1,
}: SceneToShow & {
  size?: SceneSize;
  /** 1 is the size on Today. */
  scale?: number;
}) {
  const { width, height, lead } = sceneBox(size);
  const xml = useMemo(
    () => drawScene({ scene, look, share, hasMascot, size }),
    [scene, look, share, hasMascot, size],
  );
  const mascot = hasMascot && (scene === "workshop" || scene === "close") && sceneMascots[scene];
  return (
    <View style={{ width: width * scale, height: height * scale, overflow: "hidden" }}>
      <SvgXml xml={xml} width={width * scale} height={height * scale} />
      {mascot ? (
        <View
          style={{
            position: "absolute",
            start: (lead + mascot[size].start) * scale,
            bottom: (mascot.ground - 1) * mascot[size].size * scale,
          }}
        >
          <Mascot pose={mascot.pose} size={mascot[size].size * scale} />
        </View>
      ) : null}
    </View>
  );
}
