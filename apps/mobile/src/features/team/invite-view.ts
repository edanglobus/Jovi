// What the invite sheet says in each step (B480, design/v4/invite-tech/phone-*.png), and the words of
// each failure. Plain: invite-flow.ts gives the state, the screen draws the answer.
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites
import {
  DEFAULT_LOCALE,
  DEFAULT_TECH_PERCENT,
  formatDate,
  INVITE_CHANNELS,
  INVITE_DAYS,
  type InviteChannel,
  inviteWays,
  isInviteExpired,
  type PendingInvite,
  type ResendEnd,
  resendEnd,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { InviteState, MadeInvite, WayKey } from "./invite-state";

/** Read apart from the invite; a null one is not read. */
export interface InviteFacts {
  businessName: string | null;
  defaultPercent: number | null;
  /** The business's. */
  timeZone: string;
}
type Facts = InviteFacts & { now: Date; canManage: boolean };

type Key = Parameters<typeof t>[0];
type ByChannel = Record<InviteChannel, Key>;

const WAY: ByChannel = {
  text: "team.way.text",
  whatsapp: "team.way.whatsapp",
  email: "team.way.email",
};
const OPEN: ByChannel = {
  text: "team.open.text",
  whatsapp: "team.open.whatsapp",
  email: "team.open.email",
};
const AGAIN: ByChannel = {
  text: "team.ready.again.text",
  whatsapp: "team.ready.again.whatsapp",
  email: "team.ready.again.email",
};
const OTHER: ByChannel = {
  text: "team.ready.other.text",
  whatsapp: "team.ready.other.whatsapp",
  email: "team.ready.other.email",
};
const INVITED = {
  text: "team.again.text",
  whatsapp: "team.again.whatsapp",
  email: "team.again.email",
  link: "team.again.link",
} as const;
/** The app of this way didn't open. */
export const NOT_OPENED: ByChannel = {
  text: "team.ready.noMessages",
  whatsapp: "team.ready.noWhatsapp",
  email: "team.ready.emailFailed",
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** What the owner's message says. Never who invites or the percent (issue 539). */
export const inviteMessage = (business: string | null, link: string): string =>
  business === null
    ? t("team.invite.messageNoName", { link })
    : t("team.invite.message", { business, link });

const FAILURES: Record<string, Key> = {
  already_member: "team.invite.alreadyMember",
  rate_limited: "team.invite.limited",
  validation_failed: "team.invite.checkFields",
  service_unavailable: "team.invite.noAnswer",
};
/** Why no invite was made, or why a resend was refused before it changed anything. */
export const createFailure = (code: string): string => t(FAILURES[code] ?? "team.invite.failed");

/** Why the old link can't be used anymore. */
export function endText(how: Exclude<ResendEnd, "refused">, name: string): string {
  if (how === "used") return t("team.invite.used", { name: firstName(name) });
  return t(how === "gone" ? "team.invite.gone" : "team.invite.unsure");
}

export function cancelFailure(code: string, name: string): string {
  const how = resendEnd(code);
  if (how === "used" || how === "gone") return endText(how, name);
  return t(code === "service_unavailable" ? "team.invite.noAnswer" : "team.cancel.failed");
}

/** For an alert: anyone may see it, so it names nobody. */
export function lateFailure(what: "create" | "resend" | "cancel", code: string): string {
  const how = resendEnd(code);
  if (how === "used") return t("team.late.used");
  if (what === "cancel") return cancelFailure(code, "");
  if (what === "resend" && (how === "gone" || how === "unsure")) return endText(how, "");
  return createFailure(code);
}

const dayOf = (at: string, { timeZone }: Facts) =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });

/** "Invited by email on Dec 14. The link expired on Dec 21." */
function waitingLine(invite: PendingInvite, facts: Facts): string {
  const ends = isInviteExpired(invite, facts.now) ? "team.again.ended" : "team.again.ends";
  return t("team.again.line", {
    sent: t(INVITED[invite.channel ?? "link"], { date: dayOf(invite.sentAt, facts) }),
    ends: t(ends, { date: dayOf(invite.expiresAt, facts) }),
  });
}

const untilLine = (made: MadeInvite, facts: Facts) =>
  t("team.ready.until", { date: dayOf(made.expiresAt, facts) });

const sendByView = ({ channel }: InviteState) => ({
  label: t("team.invite.sendBy"),
  options: INVITE_CHANNELS.map((value) => ({ value, label: t(WAY[value]) })),
  value: channel,
});

function contactView({ channel, phone, email, errors }: InviteState) {
  return channel === "email"
    ? {
        kind: "email" as const,
        label: t("team.invite.email"),
        value: email,
        error: errors.email ?? null,
      }
    : {
        kind: "phone" as const,
        label: t("team.invite.phone"),
        value: phone,
        error: errors.phone ?? null,
      };
}

function shareView({ name, share, percent }: InviteState, { defaultPercent }: Facts) {
  return {
    label: t("team.invite.share"),
    follow: {
      label: t("team.invite.default"),
      detail:
        defaultPercent === null
          ? t("team.invite.defaultUnread")
          : t("team.invite.defaultOf", { percent: defaultPercent }),
      picked: share === "follow",
    },
    custom: {
      label: t("team.invite.customFor", { name: firstName(name) || t("team.invite.them") }),
      hint: t("team.invite.customHint"),
      picked: share === "custom",
      percent: percent ?? defaultPercent ?? DEFAULT_TECH_PERCENT,
      less: t("team.invite.less"),
      more: t("team.invite.more"),
    },
  };
}

/** What goes out, with no real link: there is none yet. */
function messageView(channel: InviteChannel, business: string | null) {
  if (channel !== "email") {
    return {
      title: t("team.invite.messageTitle"),
      body: inviteMessage(business, t("team.invite.messageLink")),
    };
  }
  return {
    title: t("team.invite.emailTitle"),
    body:
      business === null
        ? t("team.invite.emailNoName")
        : t("team.invite.emailMessage", { business }),
  };
}

type Way = { key: WayKey; label: string; disabled: boolean };

function waysView({ made, busy }: InviteState, used: InviteChannel): Way[] {
  if (!made) return [];
  // A resend on its way ends this link, so nobody may still send it out.
  const disabled = busy !== null;
  const ways: Way[] = inviteWays(used).map((key) => ({
    key,
    label: t((key === used ? AGAIN : OTHER)[key]),
    disabled,
  }));
  return [...ways, { key: "share", label: t("team.ready.share"), disabled }];
}

function dialogView({ dialog, name, busy }: InviteState) {
  if (!dialog) return null;
  const first = firstName(name);
  return {
    title: t("team.cancel.title", { name: first }),
    // Not true anymore once they joined.
    body: dialog.ended ? "" : t("team.cancel.body", { name: first }),
    keep: t(dialog.ended ? "team.invite.close" : "team.cancel.keep"),
    cancel: t("team.cancel"),
    failed: dialog.failed,
    loading: busy === "cancel",
    /** Nothing is left to cancel. */
    isOver: dialog.ended !== null,
  };
}

function formStep(state: InviteState, facts: Facts) {
  const { name, channel, errors, busy } = state;
  return {
    head: { label: t("team.invite.cancel"), disabled: false },
    name: { label: t("team.invite.name"), value: name, error: errors.name ?? null },
    sendBy: sendByView(state),
    contact: contactView(state),
    share: shareView(state, facts),
    message: messageView(channel, facts.businessName),
    main: { label: t(OPEN[channel]), loading: busy !== null, disabled: false },
    note: t(channel === "email" ? "team.invite.noteEmail" : "team.invite.note", {
      days: INVITE_DAYS,
    }),
  };
}

function againStep(state: InviteState, facts: Facts) {
  const { name, waiting, made, busy } = state;
  const live = made ? untilLine(made, facts) : null;
  return {
    title: name,
    line: waiting ? waitingLine(waiting, facts) : live,
    // Back would show the old link while a new one takes its place.
    head: made
      ? { label: t("common.back"), disabled: busy !== null }
      : { label: t("team.invite.close"), disabled: false },
    sendBy: sendByView(state),
    contact: contactView(state),
    main: { label: t("team.again.send"), loading: busy === "send", disabled: busy !== null },
    note: t("team.again.note"),
    // Only for an invite as it was opened: a new one has its own row in Team.
    cancel: waiting
      ? { label: t("team.cancel"), disabled: busy !== null, dialog: dialogView(state) }
      : null,
  };
}

function readyLine({ channel, name, email }: MadeInvite): string {
  return channel === "email"
    ? t("team.ready.emailSent", { email: email ?? "" })
    : t("team.ready.line", { name: firstName(name) });
}

function readyStep(state: InviteState, made: MadeInvite, facts: Facts) {
  const isBusy = state.busy !== null;
  return {
    title: t("team.ready.title"),
    line: made.isEmailOut ? readyLine(made) : null,
    failed: state.failed ?? (made.isEmailOut ? null : t("team.ready.emailFailed")),
    head: { label: t("team.invite.done"), disabled: false },
    person: { name: made.name, line: untilLine(made, facts) },
    ways: waysView(state, made.channel),
    main: { label: t("team.ready.another"), loading: false, disabled: isBusy },
    note: isBusy ? t("team.ready.sending") : null,
  };
}

/** A part that does not show is null. */
interface Parts {
  title: string;
  line: string | null;
  failed: string | null;
  note: string | null;
  head: { label: string; disabled: boolean };
  name: ReturnType<typeof formStep>["name"] | null;
  sendBy: ReturnType<typeof sendByView> | null;
  contact: ReturnType<typeof contactView> | null;
  share: ReturnType<typeof shareView> | null;
  message: ReturnType<typeof messageView> | null;
  person: { name: string; line: string } | null;
  ways: ReturnType<typeof waysView>;
  main: { label: string; loading: boolean; disabled: boolean } | null;
  cancel: ReturnType<typeof againStep>["cancel"];
}

/** Everything the sheet draws. Never the link. */
export function inviteView(state: InviteState, facts: Facts): Parts & Pick<InviteState, "step"> {
  const nothing: Parts = {
    title: t("team.invite.title"),
    line: null,
    failed: null,
    note: null,
    head: { label: t("team.invite.done"), disabled: false },
    name: null,
    sendBy: null,
    contact: null,
    share: null,
    message: null,
    person: null,
    ways: [],
    main: null,
    cancel: null,
  };
  const { step, made, failed } = state;
  if (!facts.canManage || step === "refused") {
    const head = { label: t("team.invite.close"), disabled: false };
    return { ...nothing, step: "refused", line: t("team.refused"), head };
  }
  if (step === "form") return { ...nothing, step, failed, ...formStep(state, facts) };
  if (step === "again") return { ...nothing, step, failed, ...againStep(state, facts) };
  if (step === "ready" && made) return { ...nothing, step, ...readyStep(state, made, facts) };
  return { ...nothing, step: "ended", title: state.name, failed };
}

export type InviteView = ReturnType<typeof inviteView>;
