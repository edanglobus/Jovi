// Change password (B278, design L.1): the current password and a new one, sent as typed. The
// API keeps this session and ends the others (the notice says so).
import { type ApiClient, changePassword } from "@jovi/shared";
import { t } from "../../i18n";
import {
  callSafely,
  createEditState,
  type EditButton,
  type EditFieldView,
  editMessageKey,
} from "./edit-form";

type FieldKey = "current" | "new";

export interface ChangePasswordView {
  title: string;
  body: string;
  fields: EditFieldView<FieldKey>[];
  notice: string;
  button: EditButton;
  message: string | null;
}

export function createChangePasswordForm(deps: {
  api: Pick<ApiClient, "call">;
  onDone: () => void;
}) {
  const state = createEditState<FieldKey>(
    {
      current: { label: "me.login.changePassword.current" },
      new: { label: "me.login.changePassword.new", hint: "me.login.changePassword.hint" },
    },
    { current: "", new: "" },
  );

  const view = (): ChangePasswordView => ({
    title: t("me.login.changePassword.title"),
    body: t("me.login.changePassword.body"),
    fields: state.fieldViews(),
    notice: t("me.login.changePassword.notice"),
    button: { label: t("me.login.changePassword.save"), sending: state.isSending() },
    message: state.message(),
  });

  return {
    view,
    subscribe: state.subscribe,
    change: (key: FieldKey, value: string) => state.change(key, value),
    async submit() {
      if (state.isSending()) return;
      state.clear();
      if (!state.filled(["current", "new"])) return;
      state.setSending(true);
      const { current, new: next } = state.values;
      const answer = await callSafely(() =>
        deps.api.call(changePassword, { body: { currentPassword: current, newPassword: next } }),
      );
      if (answer.ok) {
        state.values.current = "";
        state.values.new = "";
        state.setSending(false);
        return deps.onDone();
      }
      const { code } = answer.error;
      // A wrong current password empties both, as Log in does: retyped, not kept in memory.
      if (code === "login_failed") {
        state.values.current = "";
        state.values.new = "";
        state.mark("current", "me.login.edit.passwordWrong");
      } else if (code === "password_rejected")
        state.mark("new", "me.login.changePassword.rejected");
      else state.say(t(editMessageKey(code)));
      state.setSending(false);
    },
  };
}

export type ChangePasswordForm = ReturnType<typeof createChangePasswordForm>;
