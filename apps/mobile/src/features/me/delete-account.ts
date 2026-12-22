// Delete my account on the phone (B324): the shared steps in words, plus what only a phone has: work
// not sent yet, named before a code can be asked for, and the mark and wipe around the delete.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import { type ApiClient, createDeleteAccountSteps, type SessionState } from "@jovi/shared";
import type { AccountWipe, AllUnsent, UnsentSource } from "../shell";
import { type DeleteAccountView, deleteAccountView, isNothingUnsent } from "./delete-account-view";
import { isSignedInAs } from "./same-person";

export type { DeleteAccountView } from "./delete-account-view";

export function createDeleteAccount(deps: {
  api: Pick<ApiClient, "call">;
  /** Who opened it. Every step is theirs, never "who is signed in". */
  userId: string;
  email: () => string;
  session: { state(): SessionState };
  unsent: () => UnsentSource | null;
  accountWipe: Pick<AccountWipe, "markSent" | "markAnswer" | "markOf" | "wipe">;
  logOut: () => Promise<void>;
  onClose: () => void;
  now: () => Date;
}) {
  const { userId, accountWipe } = deps;
  const isSamePerson = () => isSignedInAs(deps.session, userId);
  /** Null until it is read. */
  let unsent: AllUnsent | "failed" | null = null;
  /** What "Delete and drop them" was pressed for. */
  let accepted: string | null = null;
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };

  async function readUnsent() {
    unsent =
      (await deps
        .unsent()
        ?.readAll()
        .catch(() => null)) ?? "failed";
    changed();
  }
  const mustWarn = () =>
    unsent !== null &&
    unsent !== "failed" &&
    !isNothingUnsent(unsent) &&
    JSON.stringify(unsent) !== accepted;

  /** Read again right before the delete: something may have been saved since. */
  async function beforeDelete(): Promise<"go" | "stop" | "failed"> {
    await readUnsent();
    if (unsent === "failed") return "failed";
    if (mustWarn() || !isSamePerson()) return "stop";
    return (await accountWipe.markSent(userId)) ? "go" : "failed";
  }

  /** The wipe goes first: log out must not wait on a next app start to clear the phone. */
  async function wipeAndLogOut() {
    const isGone =
      steps.state().step === "deleted" ||
      (await accountWipe.markOf(userId).catch(() => null))?.state === "deleted";
    // A failed wipe keeps its mark: the next app start runs it again.
    if (isGone) await accountWipe.wipe(userId).catch(() => undefined);
    // Someone else may have logged in while the wipe ran.
    if (isSamePerson()) await deps.logOut();
  }

  const steps = createDeleteAccountSteps({
    api: deps.api,
    email: deps.email,
    now: deps.now,
    isSamePerson,
    beforeDelete,
    onAnswer: (call, answer) => accountWipe.markAnswer(userId, call, answer),
    logOut: wipeAndLogOut,
  });
  steps.subscribe(changed);

  async function open() {
    unsent = null;
    accepted = null;
    await Promise.all([steps.open(), readUnsent()]);
  }

  function close(): boolean {
    if (!steps.close()) return false;
    unsent = null;
    accepted = null;
    return true;
  }

  const view = (): DeleteAccountView =>
    deleteAccountView(steps.state(), { unsent, mustWarn: mustWarn() });

  /** The red button of the step on screen. */
  async function press() {
    const { step } = steps.state();
    if (mustWarn()) return;
    if (step === "code") await steps.deleteAccount();
    else if (unsent !== null && unsent !== "failed") await steps.askCode();
  }

  return {
    view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open,
    /** False when it must stay open: the delete is on its way, or the account is gone. */
    close,
    /** Cancel and "Keep my account". */
    keep() {
      if (close()) deps.onClose();
    },
    async dropThem() {
      if (unsent === null || unsent === "failed") return;
      accepted = JSON.stringify(unsent);
      changed();
    },
    typeWord: steps.typeWord,
    typeCode: steps.typeCode,
    press,
    resend: steps.resend,
    tryAgain: () => (steps.state().step === "code" ? press() : open()),
    logOut: steps.logOut,
  };
}

export type DeleteAccountFlow = ReturnType<typeof createDeleteAccount>;
