// The drawn scenes behind the title of Today (B782, design/v4/backgrounds/more). The drawings are the web's
// too: @jovi/tokens. It knows no background, day or job: `features/appearance` says what to show.
import {
  drawScene,
  type Look,
  type Scene as SceneName,
  sceneBox,
  sceneMascots,
  sceneNeeds,
  sceneSkies,
} from "@jovi/shared";
import { TopFade, useColors } from "@jovi/ui";
import { useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Mascot } from "./Mascot";
import { pictureRoom } from "./picture-room";
import { FILL } from "./Street";

const { width: WIDTH, height: HEIGHT, lead: LEAD } = sceneBox("narrow");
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

export function Scene({
  wordsEnd,
  ...scene
}: SceneToShow & {
  /** Where the title's words end; null: not measured yet. */
  wordsEnd: number | null;
}) {
  const { bg } = useColors();
  const { width } = useWindowDimensions();
  const [top, bottom] = sceneSkies[scene.scene][scene.look];
  const start = pictureRoom({
    width: WIDTH - LEAD,
    needs: sceneNeeds[scene.scene].narrow,
    pageWidth: width,
    wordsEnd,
  });
  return (
    <>
      <View style={{ position: "absolute", top: "100%", start: 0, end: 0, height: 150 }}>
        <TopFade from={bottom} to={bg.page} height="100%" />
      </View>
      <View style={{ ...FILL, overflow: "hidden" }}>
        <TopFade from={top} to={bottom} height="100%" />
        {start === null ? null : (
          <View style={{ position: "absolute", bottom: 0, start: start - LEAD }}>
            <Drawing {...scene} />
          </View>
        )}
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
  scale = 1,
}: SceneToShow & {
  /** 1 is the size on Today. */
  scale?: number;
}) {
  const xml = useMemo(
    () => drawScene({ scene, look, share, hasMascot, size: "narrow" }),
    [scene, look, share, hasMascot],
  );
  const mascot = hasMascot && (scene === "workshop" || scene === "close") && sceneMascots[scene];
  return (
    <View style={{ width: WIDTH * scale, height: HEIGHT * scale, overflow: "hidden" }}>
      <SvgXml xml={xml} width={WIDTH * scale} height={HEIGHT * scale} />
      {mascot ? (
        <View
          style={{
            position: "absolute",
            start: (LEAD + mascot.narrow.start) * scale,
            bottom: (mascot.ground - 1) * mascot.narrow.size * scale,
          }}
        >
          <Mascot pose={mascot.pose} size={mascot.narrow.size * scale} />
        </View>
      ) : null}
    </View>
  );
}
