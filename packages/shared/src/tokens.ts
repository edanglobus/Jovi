// Design tokens live in @jovi/tokens (B338). The v3 names (`colors`, `space`, `radius`,
// `textStyles`, `typography`) stay here until the screens move to `tokens`
// (v4); B355 deletes them. Re-exports only: never add a value here.
import { legacy } from "@jovi/tokens";

export { type StreetColors, streetColors, tokens } from "@jovi/tokens";

export const { colors, space, radius, textStyles, typography } = legacy;
export type TextStyle = legacy.TextStyle;
