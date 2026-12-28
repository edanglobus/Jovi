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
import { PagePicture } from "./PagePicture";

/** One of the drawn scenes, behind all of the box it is in. */
export function Scene({
  scene,
  look,
  share,
  hasMascot,
  size,
}: {
  scene: SceneName;
  look: Look;
  /** The part of the day's jobs that is closed, 0 to 1. */
  share: number;
  /** He may stand in it. Only some scenes have him. */
  hasMascot: boolean;
  size: SceneSize;
}) {
  const { width, height, lead } = sceneBox(size);
  const src = useMemo(
    () =>
      `data:image/svg+xml,${encodeURIComponent(drawScene({ scene, look, share, hasMascot, size }))}`,
    [scene, look, share, hasMascot, size],
  );
  const mascot = hasMascot && (scene === "workshop" || scene === "close") && sceneMascots[scene];
  return (
    <PagePicture
      sky={sceneSkies[scene][look]}
      ground={sceneGrounds[scene][look]}
      src={src}
      width={width}
      height={height}
      lead={lead}
      shows={width - lead}
      mascot={mascot ? { pose: mascot.pose, ground: mascot.ground, ...mascot[size] } : null}
      isAtEnd={scene === "close"}
    />
  );
}
