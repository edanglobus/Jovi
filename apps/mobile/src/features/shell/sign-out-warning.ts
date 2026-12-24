// Sign out while changes still wait on the phone (Edan #247, design me-sign-out-unsent-changes):
// warn with the count; "Stay signed in" or "Sign out and drop them".
// Spec: agent-os/specs/2026-12-18-2000-sign-out-warning
import { t } from "../../i18n";
import { unsentWords } from "../../i18n/unsent-words";

/** What still waits to be sent, by kind (refused "not sent" rows are not counted). */
export interface UnsentChanges {
  moves: number;
  closes: number;
  photos: number;
  /** Saved entries this phone can't read (B573); left out when there are none. */
  broken?: number;
}

/** Everything of the person that is only on this phone (B324): it all goes with the account. */
export interface AllUnsent {
  waiting: UnsentChanges;
  /** The API said no; still listed for the person to see. */
  refused: UnsentChanges;
  /** Part of the saved list can't be read: nobody can say what it holds. */
  broken: boolean;
}

/** Handed over by the feature that owns the queue, so the shell never imports it. */
export interface UnsentSource {
  read(): Promise<UnsentChanges>;
  /** Removes the waiting changes, and the ones that can't be read, of the person signed in. */
  drop(): Promise<void>;
  /** Deletes the kept photo files no saved change names. Throws when the list can't be read. */
  tidy(): Promise<void>;
  /** Throws when the list can't be read: "nothing waits" must be true before a delete (B324). */
  readAll(): Promise<AllUnsent>;
}

export interface SignOutWarning {
  title: string;
  body: string;
  stay: string;
  drop: string;
}

/** The dialog's words, or null when nothing waits. */
export function signOutWarning(unsent: UnsentChanges): SignOutWarning | null {
  const count = unsent.moves + unsent.closes + unsent.photos + (unsent.broken ?? 0);
  if (count === 0) return null;
  return {
    title: t("me.signOutUnsent.title", { count }),
    body: t("me.signOutUnsent.body", { count, things: unsentWords(unsent) }),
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
  const tidyAndSignOut = async () => {
    try {
      await source()?.tidy();
    } catch {
      // A file left behind only takes space, and the next start tidies too.
    }
    await signOut();
  };
  return {
    /** Signs out at once when nothing waits; else answers the warning and does nothing yet. */
    async start(): Promise<SignOutWarning | null> {
      const warning = signOutWarning((await source()?.read()) ?? nothing);
      if (!warning) await tidyAndSignOut();
      return warning;
    },
    /** A drop that fails still signs out: the person asked to leave (spec shape.md). */
    async dropAndSignOut(): Promise<void> {
      try {
        await source()?.drop();
      } catch {
        // The list stays for this person only and sends at their next sign in.
      }
      await tidyAndSignOut();
    },
  };
}
