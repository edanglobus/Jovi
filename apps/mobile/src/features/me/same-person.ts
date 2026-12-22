import type { SessionState } from "@jovi/shared";

/** The phone's API client sends whoever is signed in now, so a step asks first if it is still them. */
export function isSignedInAs(session: { state(): SessionState }, userId: string): boolean {
  const state = session.state();
  return state.status === "signed_in" && state.session.userId === userId;
}
