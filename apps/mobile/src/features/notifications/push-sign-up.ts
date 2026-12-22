// Saves this phone's push token for the signed-in person and removes it before sign out (B359).
// Only reads the permission: the explainer is the one place that asks (F17). The token stays in
// memory only and is never logged.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import { type PushChannel, pushChannels, type SessionStore } from "@jovi/shared";
import type { PushDevice } from "./push-device";

export interface PushSignUpDeps {
  device: PushDevice;
  /** registerPushToken; rejects when the save fails or finds no network. */
  register: (token: string) => Promise<void>;
  /** removePushToken; rejects when the remove fails or finds no network. */
  remove: (token: string) => Promise<void>;
  /** Longest wait for the remove at sign out. */
  timeoutMs: number;
}

// No logger in the app yet: a fixed line and the error's name, never the token.
const warn = (line: string, error: unknown) =>
  console.warn(line, error instanceof Error ? error.name : "unknown");

/** One person's time signed in. A late answer writes to its own run, never to the next one. */
interface Run {
  /** The token saved in this run. */
  saved: string | null;
  /** The sign-up on its way: overlapping calls share it. */
  signingUp: Promise<void> | null;
  /** The save was sent and has not answered yet. */
  sending: boolean;
  /** Set once sign out starts: no new save from here on. */
  closing: Promise<void> | null;
}

const newRun = (): Run => ({ saved: null, signingUp: null, sending: false, closing: null });

export function createPushSignUp({ device, register, remove, timeoutMs }: PushSignUpDeps) {
  let run = newRun();

  /** Never rejects. */
  async function save(mine: Run): Promise<void> {
    try {
      if ((await device.status()) !== "granted" || !device.isRealPhone()) return;
      const token = await device.token();
      if (mine !== run || mine.closing !== null || token === mine.saved) return;
      mine.sending = true;
      await register(token);
      mine.saved = token;
    } catch (error) {
      warn("push sign-up failed", error);
    } finally {
      mine.sending = false;
    }
  }

  async function removeSaved(mine: Run): Promise<void> {
    let late = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cap = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        late = true;
        resolve();
      }, timeoutMs);
    });
    const work = async () => {
      if (mine.sending) await mine.signingUp;
      // Too late or the run ended: the session may be gone, or be another person's.
      if (late || mine !== run || mine.saved === null) return;
      const token = mine.saved;
      mine.saved = null;
      await remove(token);
    };
    try {
      await Promise.race([work(), cap]);
    } catch (error) {
      warn("push token remove failed", error);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** Android needs the channels before any token (Android 13). */
    async channels(): Promise<void> {
      try {
        for (const [id, channel] of Object.entries(pushChannels)) {
          await device.setChannel(id as PushChannel, channel);
        }
      } catch (error) {
        warn("push channels failed", error);
      }
    },
    /** Saves the token once per signed-in run, when the phone allows it. */
    async signUp(): Promise<void> {
      const mine = run;
      if (mine.closing !== null) return;
      mine.signingUp ??= save(mine).finally(() => {
        mine.signingUp = null;
      });
      await mine.signingUp;
    },
    /** Removes the saved token while the session still holds one; never stops the sign out. */
    async beforeSignOut(): Promise<void> {
      run.closing ??= removeSaved(run);
      await run.closing;
    },
    /** Forgets everything about this signed-in run, so the next sign-up saves again. */
    endRun(): void {
      run = newRun();
    },
  };
}

export type PushSignUp = ReturnType<typeof createPushSignUp>;

/**
 * Ends the run with the session, also when no sign-out step runs (a 401, a session that ends by
 * itself), and after every sign out, also one that failed. A refreshed session keeps the run.
 */
export function followSignedInRun(
  pushSignUp: Pick<PushSignUp, "beforeSignOut" | "endRun">,
  auth: {
    session: Pick<SessionStore, "state" | "subscribe">;
    onBeforeSignOut: (step: () => Promise<void>) => void;
    onSignOut: (step: () => Promise<void>) => void;
  },
): void {
  const personNow = () => {
    const state = auth.session.state();
    return state.status === "signed_in" ? state.session.userId : null;
  };
  let person = personNow();
  auth.session.subscribe(() => {
    const next = personNow();
    if (next === person) return;
    person = next;
    pushSignUp.endRun();
  });
  auth.onBeforeSignOut(pushSignUp.beforeSignOut);
  auth.onSignOut(async () => pushSignUp.endRun());
}
