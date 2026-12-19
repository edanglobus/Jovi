// Me > Login & security, read only (B44): the V0 part of the "Password set" design, filled from
// `GET /v1/me/login`. Only what the API holds: email, username, and "Set" for the password.
// Spec: agent-os/specs/2026-12-19-0731-phone-password-login
import { type ApiClient, ApiFailure, getMyLogin, type MyLogin, valueOrThrow } from "@jovi/shared";
import { t } from "../../i18n";

/** The caller's own login: the route takes no user id; the key holds it so users never share a read. */
export const myLoginQuery = (api: Pick<ApiClient, "call">, userId: string | undefined) => ({
  queryKey: ["myLogin", userId] as const,
  queryFn: async (): Promise<MyLogin> => valueOrThrow(await api.call(getMyLogin, {})),
});

/** The read's error as an API code; any other throw is a plain failure, never endless loading. */
export const errorCodeOf = (error: unknown): string | null =>
  error ? (error instanceof ApiFailure ? error.code : "internal_error") : null;

export interface LoginRow {
  key: "email" | "username" | "password";
  label: string;
  value: string;
}

export type LoginSecurityView =
  | { state: "loading" }
  | { state: "failed" | "offline"; message: string; tryAgain: string }
  | { state: "ready"; title: string; subtitle: string; rows: LoginRow[]; footer: string };

export function loginSecurityView(query: {
  isPending: boolean;
  data?: MyLogin;
  errorCode: string | null;
}): LoginSecurityView {
  if (query.data) {
    const { email, username } = query.data;
    return {
      state: "ready",
      title: t("me.login.title"),
      subtitle: t("me.login.subtitle"),
      rows: [
        { key: "username", label: t("me.login.username"), value: username ?? t("me.login.notSet") },
        { key: "email", label: t("me.login.email"), value: email },
        // Every V0 account has a password; never its length or dots.
        { key: "password", label: t("me.login.password"), value: t("me.login.passwordSet") },
      ],
      footer: t("me.login.footer"),
    };
  }
  if (query.errorCode === "service_unavailable") {
    return { state: "offline", message: t("me.login.offline"), tryAgain: t("me.login.tryAgain") };
  }
  if (query.errorCode) {
    return { state: "failed", message: t("me.login.failed"), tryAgain: t("me.login.tryAgain") };
  }
  return { state: "loading" };
}
