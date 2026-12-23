// Follows who is signed in, so New job drafts leave the phone with their person (B489). Runs at
// module load; the root layout loads this feature, so a wipe owed at app start finds its step.
import { deviceStorage, onSignOut, sessionStore } from "../../auth";
import { onAccountWipe } from "../../shell";
import { followDrafts } from "../draft-store";

followDrafts(deviceStorage, { session: sessionStore, onSignOut, onAccountWipe, now: Date.now });

export function isSignedIn(userId: string): boolean {
  const state = sessionStore.state();
  return state.status === "signed_in" && state.session.userId === userId;
}
