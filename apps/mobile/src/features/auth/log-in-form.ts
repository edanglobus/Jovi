// Log in with an email or username and the password (B44, design L.2). Plain TS so the steps
// are tested in node; the screen reads `view()` through `useLogIn`. The password stays in this
// object's memory only: never in route params, storage or logs.
import { type ApiClient, type LogInResult, logIn, type SessionAdopter } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { t } from "../../i18n";
import type { DeviceId } from "./device-id";

type FieldKey = "name" | "password";

export interface LogInView {
  title: string;
  body: string;
  fields: { key: FieldKey; label: string; value: string; marked: boolean; error: string | null }[];
  forgotPassword: { label: string; href: "/forgot-password" };
  button: { label: string; sending: boolean };
  /** One line under the fields; never says which field was wrong. */
  message: string | null;
}

const messageKeys: Partial<Record<LogInResult["kind"], TextKey>> = {
  wrong: "auth.logIn.wrong",
  limited: "auth.logIn.limited",
  failed: "auth.logIn.failed",
  offline: "auth.logIn.offline",
};

const keepsPassword: LogInResult["kind"][] = ["failed", "offline", "invalid"];

const emptyKeys: Record<FieldKey, TextKey> = {
  name: "auth.forgot.nameRequired",
  password: "auth.logIn.passwordRequired",
};

export function createLogInForm(deps: {
  api: Pick<ApiClient, "call">;
  adopter: SessionAdopter;
  deviceId: DeviceId;
}) {
  const values: Record<FieldKey, string> = { name: "", password: "" };
  let empty: FieldKey[] = [];
  let wrong = false;
  let message: string | null = null;
  let sending = false;
  const listeners = new Set<() => void>();
  let current = build();

  function build(): LogInView {
    const field = (key: FieldKey, label: TextKey) => ({
      key,
      label: t(label),
      value: values[key],
      marked: wrong || empty.includes(key),
      error: empty.includes(key) ? t(emptyKeys[key]) : null,
    });
    return {
      title: t("auth.logIn.title"),
      body: t("auth.logIn.body"),
      fields: [field("name", "auth.logIn.name"), field("password", "auth.logIn.password")],
      forgotPassword: { label: t("auth.logIn.forgot"), href: "/forgot-password" },
      button: { label: t("auth.logIn.send"), sending },
      message,
    };
  }

  function changed() {
    current = build();
    for (const listener of listeners) listener();
  }

  return {
    view: (): LogInView => current,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change(key: FieldKey, value: string) {
      values[key] = value;
      empty = empty.filter((k) => k !== key);
      wrong = false;
      message = null;
      changed();
    },
    async submit() {
      if (sending) return;
      sending = true;
      message = null;
      changed();
      let result: LogInResult;
      try {
        result = await logIn(deps.api, deps.adopter, {
          name: values.name,
          password: values.password,
          deviceId: await deps.deviceId.get(),
        });
      } catch (error) {
        console.warn("log in failed", error instanceof Error ? error.name : "unknown");
        result = { kind: "failed" };
      } finally {
        sending = false;
      }
      // Keep the password only where the spec keeps what was typed (try again, no connection)
      // or a field was empty; otherwise it leaves memory as soon as an answer is in.
      if (!keepsPassword.includes(result.kind)) values.password = "";
      empty = result.kind === "invalid" ? result.empty : [];
      wrong = result.kind === "wrong";
      const key = messageKeys[result.kind];
      message = key ? t(key) : null;
      changed();
    },
  };
}

export type LogInForm = ReturnType<typeof createLogInForm>;
