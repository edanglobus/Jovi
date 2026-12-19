// Sign out while changes still wait on the phone (Edan #247, design me-sign-out-unsent-changes):
// warn with the count; "Stay signed in" or "Sign out and drop them".
// Spec: agent-os/specs/2026-12-18-2000-sign-out-warning
import { t } from "../../i18n";

/** What still waits to be sent, by kind (refused "not sent" rows are not counted). */
export interface UnsentChanges {
  moves: number;
  closes: number;
  photos: number;
}

/** Handed over by the feature that owns the queue, so the shell never imports it. */
export interface UnsentSource {
  read(): Promise<UnsentChanges>;
  /** Removes the waiting changes of the person signed in. */
  drop(): Promise<void>;
}

export interface SignOutWarning {
  title: string;
  body: string;
  stay: string;
  drop: string;
}

/** "2 status moves, 1 closed job and 1 photo": the kinds that wait, in the design's order. */
function namedChanges({ moves, closes, photos }: UnsentChanges): string {
  const parts = [
    moves > 0 ? t("me.signOutUnsent.moves", { count: moves }) : null,
    closes > 0 ? t("me.signOutUnsent.closes", { count: closes }) : null,
    photos > 0 ? t("me.signOutUnsent.photos", { count: photos }) : null,
  ].filter((part): part is string => part !== null);
  const last = parts.pop() ?? "";
  return parts.length === 0 ? last : t("me.signOutUnsent.join", { first: parts.join(", "), last });
}

/** The dialog's words, or null when nothing waits. */
export function signOutWarning(unsent: UnsentChanges): SignOutWarning | null {
  const count = unsent.moves + unsent.closes + unsent.photos;
  if (count === 0) return null;
  return {
    title: t("me.signOutUnsent.title", { count }),
    body: t("me.signOutUnsent.body", { count, things: namedChanges(unsent) }),
    stay: t("me.signOutUnsent.stay"),
    drop: t("me.signOutUnsent.drop"),
  };
}

const nothing: UnsentChanges = { moves: 0, closes: 0, photos: 0 };

export function createSignOutFlow({
  signOut,
  source,
}: {
  signOut: () => Promise<void>;
  source: () => UnsentSource | null;
}) {
  return {
    /** Signs out at once when nothing waits; else answers the warning and does nothing yet. */
    async start(): Promise<SignOutWarning | null> {
      const warning = signOutWarning((await source()?.read()) ?? nothing);
      if (!warning) await signOut();
      return warning;
    },
    /** A drop that fails still signs out: the person asked to leave (spec shape.md). */
    async dropAndSignOut(): Promise<void> {
      try {
        await source()?.drop();
      } catch {
        // The list stays for this person only and sends at their next sign in.
      }
      await signOut();
    },
  };
}
