// Which shell a session gets. The rule lives in @jovi/shared (auth/session.ts) so other
// features' tests can check it without reaching into this feature.
export { type ShellScreen, screenFor } from "@jovi/shared";
