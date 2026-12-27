// The mascot up close: rays and comic dots behind him. He is a picture of his own (MASCOT_PLACES).
import { FRAMES, type SceneDay } from "./scene";
import { dots, type Point, path, poly } from "./shapes";

const RAYS = { wide: 34, narrow: 26 } as const;

/** Dots in rings around him, smaller with each step away. */
function comicDots([x, y]: Point, isWide: boolean, isDark: boolean): string {
  const { start, lead, end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const [gap, near, largest] = isWide ? [13, 330, 6] : [9, 120, 4.4];
  const grid: Point[] = [];
  for (let top = 4, row = 0; top < ground; top += gap, row++) {
    const shift = row % 2 ? gap / 2 : 0;
    for (let left = start - lead + shift; left < end; left += gap) grid.push([left, top]);
  }
  // By size, so a few shapes hold them all.
  const bySize = new Map<number, Point[]>();
  for (const [left, top] of grid) {
    const away = Math.hypot(left - x, top - y) / near;
    const radius = Math.round((1 - away) * largest * 2) / 2;
    if (away >= 0.5 && radius > 0) {
      bySize.set(radius, [...(bySize.get(radius) ?? []), [left, top]]);
    }
  }
  const color = isDark ? "#6E95FF" : "#FFB31A";
  return [...bySize]
    .map(([radius, points]) => dots(points, radius, color, { opacity: 0.35 }))
    .join("");
}

export function drawCloseScene({ isWide, isDark }: SceneDay): string {
  const size = isWide ? "wide" : "narrow";
  const [x, y, reach] = isWide ? [740, 96, 380] : [330, 122, 143];
  const color = isDark ? "#3E68DE" : "#FFC83D";
  const count = RAYS[size];
  const edge = (angle: number): Point => [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
  // One shape: every ray fades out by the same gradient.
  const rays = Array.from({ length: count }, (_, ray) => {
    const angle = (ray / count) * Math.PI * 2 + 0.06;
    return poly([[x, y], edge(angle), edge(angle + Math.PI / count)]);
  });

  return (
    `<defs><radialGradient id="rays" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${reach}"><stop offset="0" stop-color="${color}" stop-opacity="0.6"/><stop offset="0.55" stop-color="${color}" stop-opacity="0.35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
    path(rays.join(""), "url(#rays)") +
    comicDots([x, y], isWide, isDark)
  );
}
