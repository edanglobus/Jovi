// The app's one email change draft (B278), dropped on every sign out and when someone else signs
// in, so the next person on the phone never gets the new email or the password.
import { onSignOut, sessionStore } from "../../auth";
import { clearDraftOnSignOut, createEmailChangeDraft } from "../email-change-draft";

export const emailChangeDraft = createEmailChangeDraft();

clearDraftOnSignOut(emailChangeDraft, { onSignOut, session: sessionStore });
