// What the invite sheet holds (B480): invite-flow.ts changes it, invite-view.ts words it.
import type { InviteChannel, PendingInvite, ResendEnd } from "@jovi/shared";

/** An invite with a live link, from the last answer. */
export interface MadeInvite {
  id: string;
  name: string;
  channel: InviteChannel;
  phone: string | null;
  email: string | null;
  expiresAt: string;
  link: string;
  /** Only an email can fail to go out after the invite is made. */
  isEmailOut: boolean;
}

export interface InviteState {
  /**
   * again: a new link for an invite that is there. ended: a resend after which the old link may be
   * dead. refused: no access, so nothing personal is kept.
   */
  step: "form" | "again" | "ready" | "ended" | "refused";
  name: string;
  channel: InviteChannel;
  /** Both are kept while the way changes; only the picked one is checked and sent. */
  phone: string;
  email: string;
  share: "follow" | "custom";
  /** The custom share; null until it was picked once. */
  percent: number | null;
  errors: { name?: string | undefined; phone?: string | undefined; email?: string | undefined };
  /** Why the last try failed. */
  failed: string | null;
  /** The call on its way: one at a time. */
  busy: "send" | "cancel" | null;
  /** The waiting invite as it was opened; gone once anything new was sent for it. */
  waiting: PendingInvite | null;
  made: MadeInvite | null;
  /** The cancel question. `ended`: the invite is not waiting anymore, so asking again is no use. */
  dialog: { failed: string | null; ended: Exclude<ResendEnd, "refused"> | null } | null;
}

/** A way of the ready step. */
export type WayKey = InviteChannel | "share";

export const EMPTY: InviteState = {
  step: "form",
  name: "",
  channel: "text",
  phone: "",
  email: "",
  share: "follow",
  percent: null,
  errors: {},
  failed: null,
  busy: null,
  waiting: null,
  made: null,
  dialog: null,
};
