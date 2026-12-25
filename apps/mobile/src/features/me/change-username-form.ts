// Change username (B278, design L.2, D3): the new username and the current password. The app
// only checks the username rule (D7); the API decides, and its answer fills Login & security.
import { type ApiClient, setUsername, usernameSchema } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import {
  callSafely,
  createEditState,
  type EditButton,
  type EditFieldView,
  editMessageKey,
} from "./edit-form";
import { myLoginKey } from "./login-security";

type FieldKey = "username" | "password";

export interface ChangeUsernameView {
  title: string;
  body: string;
  fields: EditFieldView<FieldKey>[];
  button: EditButton;
  message: string | null;
}

export function createChangeUsernameForm(deps: {
  api: Pick<ApiClient, "call">;
  queryClient: QueryClient;
  userId: string | undefined;
  /** The current username, or null when "Not set". */
  username: string | null;
  onDone: () => void;
}) {
  const state = createEditState<FieldKey>(
    {
      username: { label: "me.login.changeUsername.username", hint: "me.login.changeUsername.hint" },
      password: { label: "me.login.password", hint: "me.login.edit.passwordHint" },
    },
    { username: deps.username ?? "", password: "" },
  );

  const view = (): ChangeUsernameView => ({
    title: t("me.login.changeUsername.title"),
    body: t("me.login.changeUsername.body"),
    fields: state.fieldViews(),
    button: { label: t("me.login.changeUsername.save"), sending: state.isSending() },
    message: state.message(),
  });

  return {
    view,
    subscribe: state.subscribe,
    change: (key: FieldKey, value: string) => state.change(key, value),
    async submit() {
      if (state.isSending()) return;
      state.clear();
      const username = state.values.username.trim();
      // Every problem is marked before returning: a bad username and an empty password both show.
      const filled = state.filled(["username", "password"], (value) => value.trim() === "");
      const badName = username !== "" && !usernameSchema.safeParse(username).success;
      if (badName) {
        state.mark("username", "me.login.changeUsername.invalid");
        state.changed();
      }
      if (!filled || badName) return;
      state.setSending(true);
      const answer = await callSafely(() =>
        deps.api.call(setUsername, {
          body: { username, currentPassword: state.values.password },
        }),
      );
      if (answer.ok) {
        deps.queryClient.setQueryData(myLoginKey(deps.userId), answer.value);
        state.values.password = "";
        state.setSending(false);
        return deps.onDone();
      }
      const { code } = answer.error;
      // A wrong password is emptied, as Log in does: retyped, not kept in memory.
      if (code === "login_failed") {
        state.values.password = "";
        state.mark("password", "me.login.edit.passwordWrong");
      } else if (code === "username_taken") state.mark("username", "me.login.changeUsername.taken");
      else state.say(t(editMessageKey(code)));
      state.setSending(false);
    },
  };
}

export type ChangeUsernameForm = ReturnType<typeof createChangeUsernameForm>;
