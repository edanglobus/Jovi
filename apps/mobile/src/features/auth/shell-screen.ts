import type { SessionState } from "@jovi/shared";

export type ShellScreen = "loading" | "welcome" | "tabs";

/** Which shell a session gets: loading while the saved session is read, then Welcome or the tabs. */
export const screenFor = (state: SessionState): ShellScreen =>
  state.status === "loading" ? "loading" : state.status === "signed_in" ? "tabs" : "welcome";
