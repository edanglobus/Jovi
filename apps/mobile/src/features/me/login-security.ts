// Me > Login & security (B44): the V0 part of the "Password set" design, filled from
// `GET /v1/me/login`. Only what the API holds: email, username, and "Set" for the password.
// Each row opens its edit screen (B278).
// Specs: agent-os/specs/2026-12-19-0731-phone-password-login, 2026-12-20-2001-login-security-edits
import { type ApiClient, ApiFailure, getMyLogin, type MyLogin, valueOrThrow } from "@jovi/shared";
import { t } from "../../i18n";
import type { EmailChangeDraftStore } from "./email-change-draft";

/** The key holds the user id so users never share a read; an edit's answer is put here too. */
export const myLoginKey = (userId: string | undefined) => ["myLogin", userId] as const;

/** The caller's own login: the route takes no user id. */
export const myLoginQuery = (api: Pick<ApiClient, "call">, userId: string | undefined) => ({
  queryKey: myLoginKey(userId),
  queryFn: async (): Promise<MyLogin> => valueOrThrow(await api.call(getMyLogin, {})),
});

/** The read's error as an API code; any other throw is a plain failure, never endless loading. */
export const errorCodeOf = (error: unknown): string | null =>
  error ? (error instanceof ApiFailure ? error.code : "internal_error") : null;

type LoginKey = "email" | "username" | "password";

const editHrefs = {
  username: "/change-username",
  email: "/change-email",
  password: "/change-password",
} as const;

export interface LoginRow {
  key: LoginKey;
  label: string;
  value: string;
  /** The edit screen the row opens. */
  href: (typeof editHrefs)[LoginKey];
  chevron: true;
  accessibilityLabel: string;
}

function row(key: LoginKey, label: string, value: string): LoginRow {
  const accessibilityLabel = t("me.login.row", { label, value });
  return { key, label, value, href: editHrefs[key], chevron: true, accessibilityLabel };
}

/** A row tapped: Email starts a new change, so a draft left from before is never filled in. */
export function openLoginRow(
  row: Pick<LoginRow, "key" | "href">,
  deps: { push: (href: LoginRow["href"]) => void; draft: Pick<EmailChangeDraftStore, "clear"> },
) {
  if (row.key === "email") deps.draft.clear();
  deps.push(row.href);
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
        row("username", t("me.login.username"), username ?? t("me.login.notSet")),
        row("email", t("me.login.email"), email),
        // Every V0 account has a password; never its length or dots.
        row("password", t("me.login.password"), t("me.login.passwordSet")),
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
