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
import { type ReactNode, useMemo } from "react";
import { BehindTitle, SmallBehindTitle } from "./BehindTitle";
import { pictures } from "./Mascot";
import type { PicturePlace } from "./picture-room";
import "./scene.css";

export interface SceneToShow {
  scene: SceneName;
  look: Look;
  /** The part of the day's jobs that is closed, 0 to 1. */
  share: number;
  /** He may stand in it. Only some scenes have him. */
  hasMascot: boolean;
}

/** From the drawing's start to the end of all that stands before the buttons in the design. */
const WANTS = 500;

/** One of the drawn scenes behind a page's header (the `<header>` inside). */
export function Scene({ children, ...scene }: SceneToShow & { children: ReactNode }) {
  const { width, lead } = sceneBox("wide");
  return (
    <BehindTitle
      width={width - lead}
      needs={sceneNeeds[scene.scene].wide}
      wants={WANTS}
      picture={(place) => (
        <>
          <Sky {...scene} />
          {place === null ? null : <Drawing {...scene} {...place} size="wide" />}
        </>
      )}
    >
      {children}
    </BehindTitle>
  );
}

/** The same scene, small, for the picture of a page: the phone's drawing, whole at its end. */
export function SmallScene(scene: SceneToShow) {
  return (
    <SmallBehindTitle>
      <Sky {...scene} />
      <span className="scene-small">
        <Drawing {...scene} size="narrow" start={0} isShort={false} />
      </span>
    </SmallBehindTitle>
  );
}

function Sky({ scene, look }: SceneToShow) {
  const [top, bottom] = sceneSkies[scene][look];
  return (
    <>
      <span
        className="scene-sky"
        style={{ background: `linear-gradient(to bottom, ${top}, ${bottom})` }}
      />
      <span
        className="scene-fade"
        style={{ background: `linear-gradient(to bottom, ${bottom}, var(--color-bg-page))` }}
      />
    </>
  );
}

function Drawing({
  scene,
  look,
  share,
  hasMascot,
  size,
  start,
  isShort,
  under,
}: SceneToShow & PicturePlace & { size: SceneSize }) {
  const { width, height, lead } = sceneBox(size);
  const drawing = useMemo(
    () =>
      `data:image/svg+xml,${encodeURIComponent(drawScene({ scene, look, share, hasMascot, size }))}`,
    [scene, look, share, hasMascot, size],
  );
  const mascot =
    hasMascot && scene in sceneMascots && sceneMascots[scene as keyof typeof sceneMascots];
  return (
    <span className="scene-place" style={{ insetInlineStart: start, scale: under }}>
      <img
        className={isShort ? "scene-drawing fades-out" : "scene-drawing"}
        src={drawing}
        alt=""
        width={width}
        height={height}
        style={{ insetInlineStart: -lead }}
      />
      {mascot ? (
        <img
          src={pictures[mascot.pose]}
          alt=""
          width={mascot[size].size}
          height={mascot[size].size}
          style={{
            insetInlineStart: mascot[size].start,
            insetBlockEnd: (mascot.ground - 1) * mascot[size].size,
          }}
        />
      ) : null}
    </span>
  );
}
