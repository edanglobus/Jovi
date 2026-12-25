// Change email (B278, design L.3, D1): the new email and the current password ask for a 6-digit
// code at the new address; the code step confirms it. The old email works until then. An
// address someone else uses gets the same 202, so both open the code step the same way.
import {
  type ApiClient,
  type ApiResult,
  codeDigits,
  confirmEmailChange,
  DEFAULT_LOCALE,
  formatDate,
  formatTime,
  requestEmailChange,
  resendText,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import {
  callSafely,
  createEditState,
  type EditButton,
  type EditFieldView,
  editMessageKey,
} from "./edit-form";
import type { EmailChangeDraftStore } from "./email-change-draft";
import { myLoginKey } from "./login-security";

const MINUTE_MS = 60_000;

/** Why no code was sent. Says when to try again if the API gave the wait, rounded up: never too early. */
function refusedText(refused: Extract<ApiResult<never>, { ok: false }>, now: Date): string {
  const { error, retryAfterSeconds } = refused;
  if (error.code !== "rate_limited" || !retryAfterSeconds) return t(editMessageKey(error.code));
  const until = now.getTime() + retryAfterSeconds * 1000;
  const at = new Date(Math.ceil(until / MINUTE_MS) * MINUTE_MS);
  // Read now, not at module load: the phone may have moved to another zone.
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return t("me.login.edit.limitedUntil", {
    date: formatDate(at, { ...zone, show: "monthDay" }),
    time: formatTime(at, zone),
  });
}

type FieldKey = "email" | "password";

export interface ChangeEmailView {
  title: string;
  body: string;
  fields: EditFieldView<FieldKey>[];
  button: EditButton;
  message: string | null;
}

export function createChangeEmailForm(deps: {
  api: Pick<ApiClient, "call">;
  draft: EmailChangeDraftStore;
  onSent: () => void;
  now: () => Date;
}) {
  // Back from the code step: the new email is kept, the password is typed again.
  const state = createEditState<FieldKey>(
    {
      email: { label: "me.login.changeEmail.email" },
      password: { label: "me.login.password", hint: "me.login.edit.passwordHint" },
    },
    { email: deps.draft.read()?.email ?? "", password: "" },
  );

  const view = (): ChangeEmailView => ({
    title: t("me.login.changeEmail.title"),
    body: t("me.login.changeEmail.body"),
    fields: state.fieldViews(),
    button: { label: t("me.login.changeEmail.send"), sending: state.isSending() },
    message: state.message(),
  });

  return {
    view,
    subscribe: state.subscribe,
    change: (key: FieldKey, value: string) => state.change(key, value),
    async submit() {
      if (state.isSending()) return;
      state.clear();
      if (!state.filled(["email", "password"], (value) => value.trim() === "")) return;
      state.setSending(true);
      const email = state.values.email.trim();
      const password = state.values.password;
      const answer = await callSafely(() =>
        deps.api.call(requestEmailChange, { body: { newEmail: email, currentPassword: password } }),
      );
      if (answer.ok) {
        const { resendAfterSeconds } = answer.value;
        deps.draft.set({ email, password, sentAt: deps.now(), resendAfterSeconds });
        state.values.email = email;
        state.values.password = "";
        state.setSending(false);
        return deps.onSent();
      }
      const { code } = answer.error;
      // A wrong password is emptied, as Log in does: retyped, not kept in memory.
      if (code === "login_failed") {
        state.values.password = "";
        state.mark("password", "me.login.edit.passwordWrong");
      } else state.say(refusedText(answer, deps.now()));
      state.setSending(false);
    },
  };
}

export type ChangeEmailForm = ReturnType<typeof createChangeEmailForm>;

export interface EmailChangeCodeView {
  title: string;
  /** Names the new email. */
  body: string;
  edit: string;
  digits: string;
  complete: boolean;
  message: string | null;
  /** wait: "0:24" until a new code may be asked for, then null. */
  resend: { label: string; wait: string | null };
  button: EditButton;
}

export function createEmailChangeCodeForm(deps: {
  api: Pick<ApiClient, "call">;
  draft: EmailChangeDraftStore;
  queryClient: QueryClient;
  userId: string | undefined;
  onDone: () => void;
  /** The password stopped working (changed or wrong): start again from Change email. */
  onRestart: () => void;
  now: () => Date;
}) {
  let digits = "";
  let message: string | null = null;
  let sending = false;
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };

  function wait(): string | null {
    const draft = deps.draft.read();
    if (!draft) return null;
    const passed = (deps.now().getTime() - draft.sentAt.getTime()) / 1000;
    return resendText(Math.max(0, Math.ceil(draft.resendAfterSeconds - passed))).wait;
  }

  const view = (): EmailChangeCodeView => ({
    title: t("me.login.emailCode.title"),
    body: t("me.login.emailCode.sentTo", { email: deps.draft.read()?.email ?? "" }),
    edit: t("me.login.emailCode.edit"),
    digits,
    complete: codeDigits(digits).complete,
    message,
    resend: { label: t("me.login.emailCode.resend"), wait: wait() },
    button: { label: t("me.login.emailCode.confirm"), sending },
  });

  return {
    view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change(typed: string) {
      digits = codeDigits(typed).digits;
      message = null;
      changed();
    },
    async confirm() {
      const draft = deps.draft.read();
      if (sending || !draft || !codeDigits(digits).complete) return;
      sending = true;
      message = null;
      changed();
      const answer = await callSafely(() =>
        deps.api.call(confirmEmailChange, { body: { newEmail: draft.email, code: digits } }),
      );
      sending = false;
      if (answer.ok) {
        deps.queryClient.setQueryData(myLoginKey(deps.userId), answer.value);
        deps.draft.clear();
        digits = "";
        changed();
        return deps.onDone();
      }
      if (answer.error.code === "code_invalid") {
        digits = "";
        message = t("me.login.emailCode.wrong");
      } else {
        message = t(editMessageKey(answer.error.code));
      }
      changed();
    },
    async resend() {
      const draft = deps.draft.read();
      const password = draft?.password;
      if (sending || !draft || !password || wait() !== null) return;
      sending = true;
      message = null;
      changed();
      const answer = await callSafely(() =>
        deps.api.call(requestEmailChange, {
          body: { newEmail: draft.email, currentPassword: password },
        }),
      );
      sending = false;
      if (!answer.ok && answer.error.code === "login_failed") {
        deps.draft.clear();
        changed();
        return deps.onRestart();
      }
      if (answer.ok) deps.draft.resent(deps.now(), answer.value.resendAfterSeconds);
      else message = refusedText(answer, deps.now());
      changed();
    },
    /** The code step closed (back, done or gone): the password is not kept past it. */
    close() {
      deps.draft.forgetPassword();
    },
  };
}

export type EmailChangeCodeForm = ReturnType<typeof createEmailChangeCodeForm>;
