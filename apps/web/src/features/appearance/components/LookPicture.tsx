import type { Look } from "@jovi/shared";
import { PageLines } from "./PageLines";

/** A small page in one look, or half and half. Each part has its own `data-look`, so its own colors. */
export function LookPicture({ looks }: { looks: readonly Look[] }) {
  return (
    <span className="look-picture">
      {looks.map((look) => (
        <span key={look} className="look-page" data-look={look}>
          <PageLines />
        </span>
      ))}
    </span>
  );
}
