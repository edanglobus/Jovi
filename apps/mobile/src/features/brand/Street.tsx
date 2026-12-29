// The mascot's street (B676, design/v4/backgrounds/scenes): hill, houses and their light. It fills the box
// it is given.
import { type StreetScene, streetColors } from "@jovi/shared";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

type Sky = StreetScene["sky"];

/** The drawing's own numbers: x from the hill's start, y up from the ground at 147. */
export const STREET = { width: 271, height: 147 };

/** Each house: where its wall starts, how wide and high; which of its two windows is dark in the evening. */
const HOUSES = [
  { x: 90, width: 34, height: 26, dark: 0 },
  { x: 129, width: 27, height: 36, dark: 1 },
  { x: 169, width: 36, height: 24, dark: null },
  { x: 210, width: 30, height: 33, dark: 0 },
  { x: 253, width: 40, height: 29, dark: 1 },
] as const;
const TREES = [161, 245];
/** x, y and size. */
const STARS = [
  [70, 83, 0.8],
  [137, 53, 1],
  [151, 34, 0.9],
  [156, 35, 1.2],
  [183, 51, 0.9],
  [204, 83, 1],
  [210, 16, 1],
  [217, 53, 0.8],
  [222, 54, 1.1],
  [234, 31, 0.9],
  [249, 82, 0.9],
  [253, 16, 0.9],
  [255, 65, 1],
] as const;

export function StreetHouses({ sky }: { sky: Sky }) {
  const { ground, shine, house, roof, window, hasLights, star } = streetColors[sky];
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${STREET.width} ${STREET.height}`}>
      {star ? (
        <>
          <Path d="M112 58a14 14 0 1 0 12 21a11 11 0 0 1-12-21Z" fill={shine} />
          {STARS.map(([x, y, size]) => (
            <Circle key={`${x} ${y}`} cx={x} cy={y} r={size} fill={star} opacity={0.6} />
          ))}
        </>
      ) : (
        <>
          <Circle cx={110} cy={80} r={21} fill={shine} opacity={0.18} />
          <Circle cx={110} cy={80} r={12} fill={shine} />
        </>
      )}
      <Path d="M0 147Q120 113 189.55 125T271 107V147Z" fill={ground} />
      {TREES.map((x) => (
        <G key={x} fill={roof}>
          <Ellipse cx={x} cy={134} rx={6} ry={9} />
          <Rect x={x - 1} y={141} width={2} height={6} />
        </G>
      ))}
      {HOUSES.map(({ x, width, height, dark }) => {
        const top = STREET.height - height;
        const middle = x + width / 2;
        return (
          <G key={x}>
            <Rect x={x} y={top} width={width} height={height} fill={house} />
            <Path
              d={`M${x - 3} ${top}L${middle} ${top - 11}L${x + width + 3} ${top}Z`}
              fill={roof}
            />
            {[middle - 8, middle + 2].map((left, index) => (
              <Rect
                key={left}
                x={left}
                y={top + 6}
                width={6}
                height={7}
                rx={1.2}
                fill={window}
                opacity={hasLights && index === dark ? 0.25 : 0.92}
              />
            ))}
          </G>
        );
      })}
    </Svg>
  );
}
