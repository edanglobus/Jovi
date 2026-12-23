// Web PeekOver (design/v4/bax/web-first-day.png): a picture that looks over a card's top edge from
// behind. The cut under the body sits on the edge at every size; only the hands hang over the card.
import type { CSSProperties, ReactNode } from "react";

export type PeekOverProps = {
  /** A square picture with a clear background. */
  src: string;
  /** Its size on the page in px; smaller when the card is narrow. */
  size: number;
  /** Where the figure starts, as a part of the picture's height. */
  top: number;
  /** Where the body is cut, as a part of the picture's height. */
  edge: number;
  /** The card. */
  children: ReactNode;
};

export function PeekOver({ src, size, top, edge, children }: PeekOverProps) {
  const shares = {
    "--peek": `min(${size}px, 55cqw)`,
    "--peek-top": top,
    "--peek-edge": edge,
  } as CSSProperties;
  return (
    <div className="@container">
      <div
        style={shares}
        className="relative pt-[calc(var(--peek)*(var(--peek-edge)-var(--peek-top)))]"
      >
        {children}
        {/* Silent, and no click lands on it: the card's own buttons stay free. */}
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          decoding="async"
          className="pointer-events-none absolute end-[calc(var(--peek)*0.15)] top-[calc(var(--peek)*var(--peek-top)*-1)] size-(--peek)"
        />
      </div>
    </div>
  );
}
