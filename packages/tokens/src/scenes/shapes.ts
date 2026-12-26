// The small shapes every scene is made of, as SVG text. Numbers are the drawing's own px.
const round = (value: number) => Math.round(value * 100) / 100;
const attributes = (values: Record<string, string | number | undefined>) =>
  Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${typeof value === "number" ? round(value) : value}"`)
    .join("");

/** A point on the drawing. */
export type Point = readonly [x: number, y: number];
type Extra = Record<string, string | number | undefined>;

export const path = (d: string, fill: string, extra: Extra = {}) =>
  `<path${attributes({ d, fill, ...extra })}/>`;
export const box = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  rx = 0,
  extra: Extra = {},
) => `<rect${attributes({ x, y, width, height, rx: rx || undefined, fill, ...extra })}/>`;
export const dot = (cx: number, cy: number, r: number, fill: string, extra: Extra = {}) =>
  `<circle${attributes({ cx, cy, r, fill, ...extra })}/>`;
export const oval = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  extra: Extra = {},
) => `<ellipse${attributes({ cx, cy, rx, ry, fill, ...extra })}/>`;
export const line = (d: string, stroke: string, width: number, extra: Extra = {}) =>
  `<path${attributes({ d, stroke, "stroke-width": width, fill: "none", ...extra })}/>`;
export const ROUND = { "stroke-linecap": "round", "stroke-linejoin": "round" } as const;
export const faded = (opacity: number, drawing: string) => `<g opacity="${opacity}">${drawing}</g>`;

/** A drawing made around 0,0, put at a place and size. */
export const at = (x: number, y: number, scale: number, drawing: string, turn = 0) =>
  `<g transform="translate(${round(x)} ${round(y)})${turn ? ` rotate(${turn})` : ""} scale(${round(scale)})">${drawing}</g>`;

export const poly = (points: readonly Point[]) =>
  `${points.map(([x, y], index) => `${index ? "L" : "M"}${round(x)} ${round(y)}`).join("")}Z`;

/** Many dots of one size as one shape: hundreds of circles are slow on a phone. */
export const dots = (points: readonly Point[], radius: number, fill: string, extra: Extra = {}) =>
  points.length === 0
    ? ""
    : line(points.map(([x, y]) => `M${round(x)} ${round(y)}h0`).join(""), fill, radius * 2, {
        "stroke-linecap": "round",
        ...extra,
      });

/** The same "random" numbers, 0 to 1, each time it is drawn. */
export function sameNumbers(seed: number): () => number {
  let last = seed;
  return () => {
    last = (last * 16807) % 2147483647;
    return last / 2147483647;
  };
}

export const sun = (x: number, y: number, radius = 12) =>
  dot(x, y, radius * 1.8, "#FFC24A", { opacity: 0.2 }) + dot(x, y, radius, "#FFC24A");
export const moon = (x: number, y: number, scale: number) =>
  at(x, y, scale, path("M0-14a14 14 0 1 0 12 21a11 11 0 0 1-12-21Z", "#FFE3A0"));
export const cloud = (x: number, y: number, scale: number) =>
  at(
    x,
    y,
    scale,
    faded(
      0.9,
      box(-22, -4, 44, 14, "#FFFFFF", 7) + dot(-6, -5, 10, "#FFFFFF") + dot(8, -3, 8, "#FFFFFF"),
    ),
  );

/** Stars over an area, in two sizes. */
export function stars(count: number, from: Point, to: Point, seed: number) {
  const next = sameNumbers(seed);
  const all = Array.from(
    { length: count },
    (): Point => [from[0] + next() * (to[0] - from[0]), from[1] + next() * (to[1] - from[1])],
  );
  const isSmall = (_: Point, index: number) => index % 3 > 0;
  return (
    dots(all.filter(isSmall), 0.6, "#FFFFFF", { opacity: 0.55 }) +
    dots(
      all.filter((point, index) => !isSmall(point, index)),
      1.1,
      "#FFFFFF",
      { opacity: 0.75 },
    )
  );
}

/** The S of the app icon, on its own 36 px square. */
export const LOGO_S = "M18.6 9.6H15.4a4.2 4.2 0 0 0 0 8.4h5.2a4.2 4.2 0 0 1 0 8.4h-9.2";
export const logoS = (x: number, y: number, scale: number) =>
  at(x, y, scale, line(LOGO_S, "#FFFFFF", 4.2, ROUND));
