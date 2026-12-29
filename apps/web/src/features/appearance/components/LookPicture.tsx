import type { Look } from "@jovi/shared";
import { useIsNewLook } from "../../new-look";
import { PageLines } from "./PageLines";

/** The page of the new look with no drawing. */
export const NEW_LOOK = { "data-background": "servlex" } as const;

/** A small page in one look, or half and half. Each part has its own `data-look`, so its own colors. */
export function LookPicture({ looks }: { looks: readonly Look[] }) {
  const isNewLook = useIsNewLook();
  return (
    <span className="look-picture">
      {looks.map((look) => (
        <span key={look} className="look-page" data-look={look} {...(isNewLook && NEW_LOOK)}>
          <PageLines />
        </span>
      ))}
    </span>
  );
}
