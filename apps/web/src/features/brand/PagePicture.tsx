import { type CSSProperties, useMemo } from "react";
import { pictures } from "./Mascot";
import "./page-picture.css";

/** In px of the drawing at its own size. */
export interface PagePictureProps {
  /** From the page's top to where the drawing stands. */
  sky: readonly [top: string, bottom: string];
  /** Under the drawing, to the page's end. */
  ground: string;
  src: string;
  width: number;
  height: number;
  /** The drawing's start that is out of the page. */
  lead: number;
  /** The part of its width the page shows, after `lead`. */
  shows: number;
  /** `start`: after `lead`. `ground`: the part of him that is over the ground. */
  mascot: {
    pose: keyof typeof pictures;
    start: number;
    size: number;
    ground: number;
  } | null;
  /** The drawing stands on the page's very end: it comes from behind it. */
  isAtEnd?: boolean;
}

/** A drawing that stands at the end of the box it is in, as wide as the box. Decoration only. */
export function PagePicture({
  sky: [top, bottom],
  ground,
  src,
  width,
  height,
  lead,
  shows,
  mascot,
  isAtEnd = false,
}: PagePictureProps) {
  const of = (px: number) => `${(px / shows) * 100}%`;
  const style = useMemo(
    () => ({ "--sky-top": top, "--sky-bottom": bottom, "--ground": ground }) as CSSProperties,
    [top, bottom, ground],
  );
  return (
    <span
      className={isAtEnd ? "page-picture is-at-end" : "page-picture"}
      aria-hidden="true"
      style={style}
    >
      <span className="page-picture-drawing" style={{ aspectRatio: `${shows} / ${height}` }}>
        <img src={src} alt="" style={{ inlineSize: of(width), insetInlineStart: of(-lead) }} />
        {mascot ? (
          <img
            src={pictures[mascot.pose]}
            alt=""
            style={{
              insetInlineStart: of(mascot.start),
              inlineSize: of(mascot.size),
              translate: `0 ${(1 - mascot.ground) * 100}%`,
            }}
          />
        ) : null}
      </span>
    </span>
  );
}
