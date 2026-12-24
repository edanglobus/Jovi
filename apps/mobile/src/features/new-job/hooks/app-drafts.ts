// Follows who is signed in, so New job drafts leave the phone with their person (B489). Runs at
// module load; the root layout loads this feature, so a wipe owed at app start finds its step.
// The toast goes too: it names a business, and its Undo holds what was typed (B436).
import { onPersonLeaves } from "@jovi/shared";
import { deviceStorage, onSignOut, sessionStore } from "../../auth";
import { onAccountWipe } from "../../shell";
import { followDrafts } from "../draft-store";
import { sentToast } from "../sent-toast";

followDrafts(deviceStorage, { session: sessionStore, onSignOut, onAccountWipe, now: Date.now });
onPersonLeaves(sessionStore, sentToast.clear);

export function isSignedIn(userId: string): boolean {
  const state = sessionStore.state();
  return state.status === "signed_in" && state.session.userId === userId;
}
