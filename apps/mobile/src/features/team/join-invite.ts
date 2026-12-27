// Join by invite link (B38, design 210:9005 Invitation and 102:2947 Join sheet): the preview,
// the words, the join and the token kept while the person logs in. No inviter name and no
// percent until issue #539. Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone
import { type ApiClient, type Business, joinInvite, previewInvite, toE164 } from "@jovi/shared";
import { t } from "../../i18n";

type Call = ApiClient["call"];

export type InvitationLoad =
  | { status: "loading" }
  | { status: "loaded"; businessName: string }
  | { status: "gone" }
  | { status: "offline" }
  | { status: "failed" };

const OFFLINE = "service_unavailable";
/** Every dead link answers one of these; a bad token fails the length check (400). */
const GONE = new Set(["invite_not_found", "invite_expired", "validation_failed"]);

/** Asks the API for the business name; the token goes in the body only. */
export async function readInvitation(deps: { call: Call; token: string }): Promise<InvitationLoad> {
  const answer = await deps.call(previewInvite, { body: { token: deps.token } });
  if (answer.ok) return { status: "loaded", businessName: answer.value.invite.businessName };
  if (GONE.has(answer.error.code)) return { status: "gone" };
  return answer.error.code === OFFLINE ? { status: "offline" } : { status: "failed" };
}

const linkNumbers = new Map<string, number>();

/**
 * The cache key of an invite's read: a number per link, so one never shows the business of another.
 * Never the token itself, as tools may print keys.
 */
export function invitationKey(token: string | null): readonly ["invitation", number] {
  if (token === null) return ["invitation", 0];
  const nth = linkNumbers.get(token) ?? linkNumbers.size + 1;
  linkNumbers.set(token, nth);
  return ["invitation", nth];
}

export const isInvitationKey = (key: readonly unknown[]): boolean => key[0] === "invitation";

/** Two letters for the business tile: "Bright Home" -> "BH", "Keys" -> "KE". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1
      ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`
      : (words[0] ?? "").slice(0, 2);
  return letters.toUpperCase();
}

export type InvitationView =
  | { kind: "loading"; title: string }
  | { kind: "gone"; title: string; action: string }
  | { kind: "offline" | "failed"; title: string; body: string; action: string }
  | {
      kind: "loaded";
      eyebrow: string;
      title: string;
      initials: string;
      card: string;
      cardBody: string;
      benefits: string[];
      logIn: string;
      createAccount: string;
    };

export function invitationView(load: InvitationLoad): InvitationView {
  if (load.status === "loading") return { kind: "loading", title: t("team.join.loading") };
  if (load.status === "gone") {
    return { kind: "gone", title: t("team.join.gone"), action: t("team.join.home") };
  }
  if (load.status === "offline" || load.status === "failed") {
    return {
      kind: load.status,
      title: t(`team.join.${load.status}.title`),
      body: t(`team.join.${load.status}.body`),
      action: t("team.join.retry"),
    };
  }
  return {
    kind: "loaded",
    eyebrow: t("team.join.eyebrow"),
    title: t("team.join.title", { business: load.businessName }),
    initials: initials(load.businessName),
    card: t("team.join.card"),
    cardBody: t("team.join.cardBody"),
    benefits: [t("team.join.offers"), t("team.join.money")],
    logIn: t("team.join.logIn"),
    createAccount: t("team.join.createAccount"),
  };
}

/** Holds one invite token while the person logs in. Memory only: a killed app forgets it. */
export function createInviteTokenStore() {
  let token: string | null = null;
  return {
    keep(next: string) {
      token = next;
    },
    peek: () => token,
    /** Gives the token once, then forgets it. */
    take() {
      const kept = token;
      token = null;
      return kept;
    },
    clear() {
      token = null;
    },
  };
}

export type InviteTokenStore = ReturnType<typeof createInviteTokenStore>;

/** The app's one store, shared by the Invitation screen and the signed-in tabs. */
export const inviteTokens = createInviteTokenStore();

/** Log in or Create account from the Invitation screen: keeps the token for after sign in. */
export function startSignIn(
  store: InviteTokenStore,
  token: string,
  way: "log_in" | "create_account",
): { href: "/log-in" | "/create-account" } {
  store.keep(token);
  return { href: way === "log_in" ? "/log-in" : "/create-account" };
}

/** After sign in: the Join sheet to open, once. */
export function afterSignIn(store: InviteTokenStore): { token: string } | null {
  const token = store.take();
  return token === null ? null : { token };
}

/** Not now: closes the sheet and sends nothing; the invite stays open on the server. */
export function notNow(store: InviteTokenStore): void {
  store.clear();
}

export function joinSheetView(read: { businessName: string; otherBusinesses: string[] }) {
  const rows = [{ label: t("team.join.sheet.role"), value: t("team.join.sheet.tech") }];
  if (read.otherBusinesses.length > 0) {
    rows.push({
      label: t("team.join.sheet.alreadyIn"),
      value: read.otherBusinesses.join(t("team.join.sheet.joiner")),
    });
  }
  return {
    phone: t("team.join.sheet.phone"),
    phoneHint: t("team.join.sheet.phoneHint"),
    eyebrow: t("team.join.sheet.eyebrow"),
    initials: initials(read.businessName),
    title: t("team.join.sheet.title", { business: read.businessName }),
    body: t(read.otherBusinesses.length > 0 ? "team.join.sheet.body" : "team.join.sheet.bodyFirst"),
    rows,
    join: t("team.join.sheet.join"),
    notNow: t("team.join.sheet.notNow"),
  };
}

export type JoinOutcome =
  | { kind: "joined"; business: Business; href: "/" }
  | { kind: "phone" | "already" | "gone" | "offline" | "failed"; text: string };

/** Join this business: joinInvite, then a session refresh so the token holds the business. */
export async function joinBusiness(deps: {
  call: Call;
  refreshSession: () => Promise<unknown>;
  token: string;
  /** The person's own phone as typed: the invite may have gone to another one. Empty: none given. */
  phone: string;
  /** The businesses this phone knew before the join. */
  mine: readonly string[];
}): Promise<JoinOutcome> {
  const phone = toE164(deps.phone);
  if (!phone.ok && phone.error === "phone_invalid") {
    return { kind: "phone", text: t("team.invite.phoneInvalid") };
  }
  const answer = await deps.call(joinInvite, {
    body: { token: deps.token, ...(phone.ok && { phone: phone.value }) },
  });
  if (answer.ok) {
    // `mine` can be old, so read the session again before either answer.
    await deps.refreshSession();
    // An owner who tries their own link: it still works for the tech.
    if (deps.mine.includes(answer.value.business.id)) {
      return { kind: "already", text: t("team.join.already") };
    }
    return { kind: "joined", business: answer.value.business, href: "/" };
  }
  const code = answer.error.code;
  if (GONE.has(code)) return { kind: "gone", text: t("team.join.gone") };
  if (code === OFFLINE) return { kind: "offline", text: t("team.join.offlineJoin") };
  if (code === "rate_limited") return { kind: "failed", text: t("team.join.tooMany") };
  return { kind: "failed", text: t("team.join.failedJoin") };
}
