// The drawn scenes behind a page (B782, design/v4/backgrounds/more). The drawings are the web's too:
// @jovi/tokens. It knows no background, day or job: `features/appearance` says what to show.
import {
  drawScene,
  type Look,
  type Scene as SceneName,
  type SceneSize,
  sceneBox,
  sceneGrounds,
  sceneMascots,
  sceneSkies,
} from "@jovi/shared";
import { useMemo } from "react";
import { SvgXml } from "react-native-svg";
import { PagePicture } from "./PagePicture";

export function Scene({
  scene,
  look,
  share,
  hasMascot,
  size,
  foot,
}: {
  scene: SceneName;
  look: Look;
  /** The part of the day's jobs that is closed, 0 to 1. */
  share: number;
  /** He may stand in it. Only some scenes have him. */
  hasMascot: boolean;
  size: SceneSize;
  /** The px of ground under it. The close-up has none: he looks out from behind the page's end. */
  foot: number;
}) {
  const { width, height, lead } = sceneBox(size);
  const xml = useMemo(
    () => drawScene({ scene, look, share, hasMascot, size }),
    [scene, look, share, hasMascot, size],
  );
  const mascot = hasMascot && (scene === "workshop" || scene === "close") && sceneMascots[scene];
  return (
    <PagePicture
      sky={sceneSkies[scene][look]}
      ground={sceneGrounds[scene][look]}
      foot={scene === "close" ? 0 : foot}
      drawing={<SvgXml xml={xml} width="100%" height="100%" />}
      width={width}
      height={height}
      lead={lead}
      shows={width - lead}
      mascot={mascot ? { pose: mascot.pose, ground: mascot.ground, ...mascot[size] } : null}
    />
  );
}
