// Saves this phone's push token for the signed-in person and removes it before sign out (B359).
// Sign out also stops delivery on the phone, whatever the server still knows (B388), and so does a
// session that ends by itself (B495) or was already gone at app open (B512).
// Only reads the permission: the explainer is the one place that asks (F17). The token stays in
// memory only and is never logged.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup, 2026-12-23-0009-push-follow-ups,
// 2026-12-23-0036-push-stops-with-session, 2026-12-23-2110-push-stops-dead-session
import {
  offerPushActions,
  offerPushCategory,
  onPersonLeaves,
  type PushChannel,
  pushChannels,
  type SessionStore,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { PushDevice } from "./push-device";
import { isTimeout, within } from "./step-cap";

export interface PushSignUpDeps {
  device: PushDevice;
  /** registerPushToken; rejects when the save fails or finds no network. */
  register: (token: string) => Promise<void>;
  /** removePushToken; rejects when the remove fails or finds no network. */
  remove: (token: string) => Promise<void>;
  /** False once the session ended: a late yes in the permission dialog must not sign up. */
  isSignedIn: () => boolean;
  /** Longest wait at sign out, for the token read, a save on its way and the remove together. */
  timeoutMs: number;
}

// No logger in the app yet: a fixed line and the error's name, never the token.
export const warn = (line: string, error: unknown) =>
  console.warn(line, error instanceof Error ? error.name : "unknown");

/** Both offer buttons answer in the app, on an unlocked phone (B361). */
const answers = { opensApp: true, needsUnlock: true };

/** Longest wait for each call to the phone or the save, so a stuck one never blocks the next. */
const STEP_TIMEOUT_MS = 10_000;

/** One person's time signed in. A late answer writes to its own run, never to the next one. */
interface Run {
  /** The phone's token, known once read: the server may have it even if no save answered. */
  token: string | null;
  /** The token whose save answered in this run. */
  saved: string | null;
  /** Work on its way, shared by the calls that need it. */
  reading: Promise<string> | null;
  sending: Promise<void> | null;
  signingUp: Promise<void> | null;
  /** A sign-up ran, so this person needs delivery on. */
  started: boolean;
  /** Set once sign out starts: no new save from here on. */
  closing: Promise<void> | null;
}

const newRun = (): Run => ({
  token: null,
  saved: null,
  reading: null,
  sending: null,
  signingUp: null,
  started: false,
  closing: null,
});

export function createPushSignUp({
  device,
  register,
  remove,
  isSignedIn,
  timeoutMs,
}: PushSignUpDeps) {
  let run = newRun();
  /** The newest stop, shared by all runs. Never rejects. */
  let stopping = Promise.resolve();
  const maySave = (mine: Run) => mine === run && mine.closing === null;

  /** One read, capped. A read turns delivery on, so one that ends after its cap may need a stop. */
  async function readOnPhone(): Promise<string> {
    const read = device.token();
    try {
      return await within(read, STEP_TIMEOUT_MS);
    } catch (error) {
      if (isTimeout(error)) {
        const ended = () => stopUnlessNeeded(run);
        void read.then(ended, ended);
      }
      throw error;
    }
  }

  /** Never asks the phone. Null: this phone has no token (simulator, old build). */
  async function readToken(mine: Run): Promise<string | null> {
    if (!device.isRealPhone()) return null;
    // A late stop would kill the token read now, so let it end first (it has its own cap).
    mine.reading ??= stopping
      .then(readOnPhone)
      .then((token) => {
        mine.token = token;
        return token;
      })
      .finally(() => {
        mine.reading = null;
      });
    return mine.reading;
  }

  /** Never rejects. */
  async function save(mine: Run): Promise<void> {
    if (!maySave(mine)) return;
    try {
      const status = await within(device.status(), STEP_TIMEOUT_MS);
      if (status !== "granted" || !maySave(mine)) return;
      const token = await readToken(mine);
      if (token === null || token === mine.saved || !maySave(mine)) return;
      mine.sending = within(register(token), STEP_TIMEOUT_MS);
      await mine.sending;
      mine.saved = token;
    } catch (error) {
      warn("push sign-up failed", error);
    } finally {
      mine.sending = null;
    }
  }

  /** Never rejects. */
  function stopDelivery(): Promise<void> {
    stopping = stopping
      .then(() => within(device.stopDelivery(), STEP_TIMEOUT_MS))
      .catch((error) => warn("push stop failed", error));
    return stopping;
  }

  /**
   * Stops delivery once this run's read is over, as a read turns it back on. By then the next
   * person may be signed in and need it: then no stop. Never rejects.
   */
  async function stopUnlessNeeded(mine: Run): Promise<void> {
    await mine.reading?.catch(() => undefined);
    if (run.started && run.closing === null) return;
    await stopDelivery();
  }

  /**
   * Always tries the remove, also when no save answered in this run: an earlier app run or a lost
   * answer may have left the token on the server. Removing twice is safe. Never rejects.
   */
  async function leave(mine: Run): Promise<void> {
    if (!device.isRealPhone()) return;
    let late = false;
    const readOnce = () =>
      readToken(mine).catch((error) => {
        warn("push token read failed", error);
        return null;
      });
    const removeToken = async (token: string) => {
      // Let a save land first, but keep a third of the time for the remove.
      if (mine.sending !== null)
        await within(mine.sending, (timeoutMs * 2) / 3).catch(() => undefined);
      // Too late or the run ended: the session may be gone, or be another person's.
      if (late || mine !== run) return;
      await remove(token).catch((error) => warn("push token remove failed", error));
    };
    const work = async () => {
      let token = mine.token ?? (await readOnce());
      if (token === null && !late && mine === run) token = await readOnce();
      await Promise.all([token === null ? undefined : removeToken(token), stopUnlessNeeded(mine)]);
    };
    try {
      await within(work(), timeoutMs);
    } catch (error) {
      warn("push sign-out failed", error);
    } finally {
      late = true;
    }
  }

  /** Android needs the channels before any token (Android 13). Also sets the offer buttons (B361). */
  async function channels(): Promise<void> {
    try {
      for (const [id, channel] of Object.entries(pushChannels)) {
        await within(device.setChannel(id as PushChannel, channel), STEP_TIMEOUT_MS);
      }
    } catch (error) {
      warn("push channels failed", error);
    }
    try {
      const buttons = [
        { id: offerPushActions.accept, label: t("notifications.offerAccept"), ...answers },
        { id: offerPushActions.decline, label: t("notifications.offerCant"), ...answers },
      ];
      await within(device.setButtons(offerPushCategory, buttons), STEP_TIMEOUT_MS);
    } catch (error) {
      warn("push buttons failed", error);
    }
  }

  /** Saves the token once per signed-in run, when the phone allows it. */
  async function signUp(): Promise<void> {
    // Before `started`: a started run would hold back a late stop.
    if (!isSignedIn()) return;
    const mine = run;
    mine.started = true;
    if (mine.signingUp !== null) {
      await mine.signingUp;
      // It may have read "not granted" just before the explainer's yes: try once more.
      if (mine.saved !== null) return;
    }
    mine.signingUp ??= save(mine).finally(() => {
      mine.signingUp = null;
    });
    await mine.signingUp;
  }

  /** Forgets everything about this signed-in run, so the next sign-up saves again. */
  function endRun(): void {
    run = newRun();
  }

  return {
    channels,
    signUp,
    /** The tabs open: channels, then the sign-up, unless that person left meanwhile. */
    async start(): Promise<void> {
      const mine = run;
      await channels();
      if (maySave(mine)) await signUp();
    },
    /** Removes the token while there is a session and stops delivery; never stops the sign out. */
    async beforeSignOut(): Promise<void> {
      run.closing ??= leave(run);
      await run.closing;
    },
    endRun,
    /**
     * Ends the run and stops delivery on the phone. A remove needs the session, so the server keeps
     * the token, but sends nothing to it once its session is gone (B512). After a normal sign out
     * `leave` has already stopped it.
     */
    sessionEnded(): void {
      const ended = run;
      endRun();
      if (ended.closing === null && device.isRealPhone()) void stopUnlessNeeded(ended);
    },
  };
}

export type PushSignUp = ReturnType<typeof createPushSignUp>;

/**
 * At app open (B512): "signed out" is also what no network looks like, so stop only when no session
 * is saved. Asks at each "signed out" until it stopped once or someone signed in; after a log in
 * `onPersonLeaves` does the stop.
 */
function stopWhenNobodySaved(
  { sessionEnded }: Pick<PushSignUp, "sessionEnded">,
  {
    session,
    hasSavedSession,
  }: {
    session: Pick<SessionStore, "state" | "subscribe">;
    hasSavedSession: () => Promise<boolean>;
  },
): void {
  let done = false;
  const check = async () => {
    const { status } = session.state();
    if (status === "signed_in") done = true;
    if (done || status !== "signed_out") return;
    try {
      const saved = await hasSavedSession();
      // Someone may have signed in, or another check stopped it, during the read.
      if (saved || done) return;
      done = true;
      sessionEnded();
    } catch (error) {
      warn("saved session read failed", error);
    }
  };
  session.subscribe(() => void check());
  void check();
}

/**
 * Ends the run with the session and stops delivery, also when no sign-out step runs (a 401, a
 * session that ends by itself). Ends it after every sign out too, also one that failed. A
 * refreshed session keeps the run. Until someone is signed in, a phone with no saved session stops too.
 */
export function followSignedInRun(
  pushSignUp: Pick<PushSignUp, "beforeSignOut" | "endRun" | "sessionEnded">,
  auth: {
    session: Pick<SessionStore, "state" | "subscribe">;
    /** Rejects when the read fails: then nothing is stopped. */
    hasSavedSession: () => Promise<boolean>;
    onBeforeSignOut: (step: () => Promise<void>) => void;
    onSignOut: (step: () => Promise<void>) => void;
  },
): void {
  onPersonLeaves(auth.session, pushSignUp.sessionEnded);
  stopWhenNobodySaved(pushSignUp, auth);
  auth.onBeforeSignOut(pushSignUp.beforeSignOut);
  auth.onSignOut(async () => pushSignUp.endRun());
}
