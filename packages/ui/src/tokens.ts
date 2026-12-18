// Design tokens live in @jovi/shared (ADR 0016), so the phone and the web read one source.
// Re-exported here so components keep importing them from "../tokens".
export { colors, radius, space, textStyles, typography } from "@jovi/shared";
