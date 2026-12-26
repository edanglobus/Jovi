// The invite behind the link (B478). The token goes in the request body only.
import {
  type ApiClient,
  inviteLink,
  inviteTokenFrom,
  previewInvite,
  type ReadInvitePreview,
} from "@jovi/shared";

export type Invitation =
  | { state: "loading" }
  | { state: "live"; invite: ReadInvitePreview; appLink: string }
  | { state: "gone" | "limited" | "failed" };

/** Every dead link answers one of these; a cut-off token fails the length check. */
const GONE = new Set(["invite_not_found", "validation_failed"]);

/** Reads the invite named by the address's hash (`#t=<token>`). */
export async function readInvitation(call: ApiClient["call"], hash: string): Promise<Invitation> {
  // One reader for every link form; only the hash matters here.
  const token = inviteTokenFrom(`jovi://join${hash}`);
  if (token === null) return { state: "gone" };
  const answer = await call(previewInvite, { body: { token } });
  if (answer.ok) return { state: "live", invite: answer.value.invite, appLink: inviteLink(token) };
  if (GONE.has(answer.error.code)) return { state: "gone" };
  return { state: answer.error.code === "rate_limited" ? "limited" : "failed" };
}
