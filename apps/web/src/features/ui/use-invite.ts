// The invite form's state for Team and setup (B479): the fields, the send (one at a time), opening
// Messages or WhatsApp, the ways once the link is ready, and a new link for a waiting invite.
// The join link is only in this state: never in a cache, gone on `reset`, on leaving and on a change
// of business. An answer that lands after that opens nothing and shows nothing.
import {
  codeOf,
  DEFAULT_TECH_PERCENT,
  type InviteChannel,
  type InviteContact,
  inviteAppUrl,
  inviteWays,
  isInviteExpired,
  type PendingInvite,
} from "@jovi/shared";
import type { DrawerActionRow } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { t } from "../../i18n";
import { browserTimeZone, useBusinessDay } from "./business-day";
import { firstNameOf } from "./first-name";
import {
  checkContact,
  checkInvite,
  EMPTY_INVITE,
  type InviteErrors,
  type InviteForm,
  inviteDay,
  inviteErrorText,
  inviteMessage,
  isRefused,
  type NewInvite,
  resendEndText,
  sendInvite,
  sendInviteAgain,
  splitQuery,
} from "./invite";
import { myBusinessesQuery } from "./my-businesses";
import { stepPercent } from "./percent-step";
import { phoneText } from "./phone";

type Made = Awaited<ReturnType<typeof sendInvite>>;
type State = {
  /** ended: a resend after which the old link may be dead. Only `failed` shows, and Done. */
  step: "form" | "again" | "ready" | "ended";
  form: InviteForm;
  errors: InviteErrors;
  failed: string | null;
  busy: boolean;
  /** The last answer, with the link. */
  made: Made | null;
  copy: "copied" | "refused" | null;
};
type Ask =
  | { kind: "new"; invite: NewInvite }
  | { kind: "again"; id: string; name: string; contact: InviteContact };

type Answer = { ok: true; made: Made } | { ok: false; code: string };
async function answerOf(businessId: string, ask: Ask): Promise<Answer> {
  try {
    const made = await (ask.kind === "new"
      ? sendInvite(businessId, ask.invite)
      : sendInviteAgain(businessId, ask.id, ask.contact));
    return { ok: true, made };
  } catch (error) {
    return { ok: false, code: codeOf(error) ?? "internal_error" };
  }
}

const contactForm = (
  invite: Pick<PendingInvite, "name" | "phone" | "email" | "channel">,
  channel = invite.channel ?? "text",
): InviteForm => ({
  ...EMPTY_INVITE,
  name: invite.name,
  channel,
  phone: phoneText(invite.phone),
  email: invite.email ?? "",
});

const startOf = (invite: PendingInvite | null, start = EMPTY_INVITE): State => ({
  step: invite ? "again" : "form",
  form: invite ? contactForm(invite) : start,
  errors: {},
  failed: null,
  busy: false,
  made: null,
  copy: null,
});

const INVITED_BY = {
  text: "team.waiting.byText",
  whatsapp: "team.waiting.byWhatsapp",
  email: "team.waiting.byEmail",
  link: "team.waiting.byLink",
} as const;
/** "Invited by email on Dec 14. The link expired on Dec 21." */
function waitingLine(invite: PendingInvite, timeZone: string | null): string {
  if (timeZone === null) return "";
  const ends = isInviteExpired(invite, new Date()) ? "team.waiting.ended" : "team.waiting.ends";
  const sent = t(INVITED_BY[invite.channel ?? "link"], {
    date: inviteDay(invite.sentAt, timeZone),
  });
  return `${sent} ${t(ends, { date: inviteDay(invite.expiresAt, timeZone) })}`;
}

const waitingUntil = (made: Made, timeZone: string | null) =>
  timeZone === null
    ? ""
    : t("team.ready.until", { date: inviteDay(made.invite.expiresAt, timeZone) });

function readyLine({ invite, emailSent }: Made): string {
  if (invite.channel !== "email") return t("team.ready.line", { name: firstNameOf(invite.name) });
  if (emailSent === false) return t("team.ready.emailFailed");
  return t("team.ready.emailSent", { email: invite.email ?? "" });
}

/** WhatsApp opens in a tab. A browser lets one open only in the press, so it opens empty then. */
function emptyTab(channel: InviteChannel): Window | null {
  if (channel !== "whatsapp") return null;
  const tab = window.open("", "_blank");
  // The page that comes there must not reach this one.
  if (tab) tab.opener = null;
  return tab;
}

function follow(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.click();
}

const MAIN = {
  text: "team.open.text",
  whatsapp: "team.open.whatsapp",
  email: "team.open.email",
} as const;
const AGAIN = {
  text: "team.again.text",
  whatsapp: "team.again.whatsapp",
  email: "team.again.email",
} as const;
const OTHER = {
  text: "team.other.text",
  whatsapp: "team.other.whatsapp",
  email: "team.other.email",
} as const;
const ICONS = { text: "message", whatsapp: "chat", email: "mail" } as const;

/** The default share and the business's name; null until read, or when the read fails. */
function useInviteFacts(businessId: string | null) {
  const split = useQuery(splitQuery(businessId));
  const mine = useQuery({ ...myBusinessesQuery, enabled: businessId !== null });
  return {
    defaultPercent: split.data?.split.defaultTechPercent ?? null,
    businessName: mine.data?.businesses.find((one) => one.id === businessId)?.name ?? null,
  };
}

/** The zone of an invite's dates (B603). Null until read, so a wrong day never shows first. */
function useInviteZone(businessId: string | null): string | null {
  const { timeZone, zone } = useBusinessDay(businessId);
  return zone === "failed" ? browserTimeZone() : timeZone;
}

/** The title and the line under it. */
function headOf(
  { step, made, form }: State,
  invite: PendingInvite | null,
  timeZone: string | null,
) {
  if (step === "form") return { title: t("team.inviteTech"), line: t("team.invite.line") };
  if (step === "ended") return { title: form.name, line: "" };
  if (made === null) {
    return { title: invite?.name ?? "", line: invite ? waitingLine(invite, timeZone) : "" };
  }
  return step === "ready"
    ? { title: t("team.ready.title"), line: readyLine(made) }
    : { title: made.invite.name, line: waitingUntil(made, timeZone) };
}

export type InviteOptions = {
  businessId: string | null;
  /** A waiting invite to send again. */
  invite?: PendingInvite | null;
  /** What a new invite's form starts with: typed before the page was left. */
  start?: InviteForm | undefined;
  /** An invite was made or is gone: read the list again. */
  onChanged?: () => void;
  /** Access is gone (403, 404). Left out: the form says it failed; a resend's link goes. */
  onLost?: () => void;
};

export type InviteView = ReturnType<typeof useInvite>;

export function useInvite({ businessId, invite = null, start, onChanged, onLost }: InviteOptions) {
  const [state, setState] = useState(() => startOf(invite, start));
  // A new business starts clean, set during render so nothing of A shows on B.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setState(startOf(null));
  }
  const id = useId();
  // The send on its way, with its tab: also stops a second press before the button is off.
  const sending = useRef<{ tab: Window | null } | null>(null);
  const drop = () => {
    sending.current?.tab?.close();
    sending.current = null;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: leaving a business drops its send
  useEffect(() => drop, [businessId]);

  const { defaultPercent, businessName } = useInviteFacts(businessId);
  const timeZone = useInviteZone(businessId);
  const { step, form, made, busy } = state;
  const isDone = step === "ready" || step === "ended";
  const set = (parts: Partial<State>) => setState((now) => ({ ...now, ...parts }));
  const change = (parts: Partial<InviteForm>, errors: InviteErrors = {}) =>
    setState((now) => ({
      ...now,
      form: { ...now.form, ...parts },
      errors: { ...now.errors, ...errors },
    }));
  const field = (which: "name" | "contact") => document.getElementById(`${id}-${which}`);

  function onFailed(code: string, ask: Ask) {
    const lost = isRefused(code) || (code === "not_found" && ask.kind === "new");
    if (lost && onLost) {
      onLost();
      return;
    }
    const end = ask.kind === "again" ? resendEndText(code, firstNameOf(ask.name)) : null;
    if (end === null) {
      set({ busy: false, failed: inviteErrorText(code) });
      return;
    }
    set({ step: "ended", busy: false, failed: end, made: null });
    onChanged?.();
  }

  function onMade(answer: Made, tab: Window | null) {
    set({ step: "ready", busy: false, made: answer });
    const { channel, phone } = answer.invite;
    const url = inviteAppUrl(channel ?? "text", phone, inviteMessage(businessName, answer.link));
    if (url === null) return;
    if (channel === "whatsapp") tab?.location.replace(url);
    else follow(url);
  }

  async function send(ask: Ask) {
    if (businessId === null || sending.current) return;
    const { channel } = ask.kind === "new" ? ask.invite : ask.contact;
    const own = { tab: emptyTab(channel) };
    sending.current = own;
    set({ busy: true, errors: {}, failed: null, copy: null });
    const answer = await answerOf(businessId, ask);
    if (sending.current !== own) {
      // Closed meanwhile: shown nowhere, but it may have been made.
      onChanged?.();
      return;
    }
    sending.current = null;
    if (answer.ok) {
      onMade(answer.made, own.tab);
      onChanged?.();
    } else {
      own.tab?.close();
      onFailed(answer.code, ask);
    }
  }

  function onPress() {
    if (isDone) return;
    const old = made?.invite ?? invite;
    if (step === "again" && old) {
      const checked = checkContact(form);
      if (checked.ok) {
        void send({ kind: "again", id: old.id, name: old.name, contact: checked.contact });
        return;
      }
      set({ errors: checked.errors });
      field("contact")?.focus();
      return;
    }
    const checked = checkInvite(form);
    if (checked.ok) {
      void send({ kind: "new", invite: checked.invite });
      return;
    }
    set({ errors: checked.errors });
    field(checked.errors.name ? "name" : "contact")?.focus();
  }

  async function onCopy(link: string) {
    // No clipboard on a page without https, or the browser refuses.
    const copy = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(link))
      .then(
        () => "copied" as const,
        () => "refused" as const,
      );
    setState((now) => (now.made?.link === link ? { ...now, copy } : now));
  }

  /** One way of the ready step: a link with the same join link, the same email again, or a form. */
  function wayOf(channel: InviteChannel, { invite: ready, link }: Made): DrawerActionRow {
    const icon = ICONS[channel];
    const label = t((ready.channel === channel ? AGAIN : OTHER)[channel]);
    const href = inviteAppUrl(channel, ready.phone, inviteMessage(businessName, link));
    if (href) return { icon, label, href, newTab: channel === "whatsapp" };
    const { email } = ready;
    return {
      icon,
      label,
      onSelect:
        channel === "email" && email !== null
          ? () => {
              const contact = { channel, email };
              void send({ kind: "again", id: ready.id, name: ready.name, contact });
            }
          : () => set({ step: "again", form: contactForm(ready, channel), failed: null }),
    };
  }

  function waysOf(now: Made): DrawerActionRow[] {
    const ways: DrawerActionRow[] = [
      ...inviteWays(now.invite.channel ?? "text").map((channel) => wayOf(channel, now)),
      {
        icon: "link",
        label: t(state.copy === "copied" ? "team.ready.copied" : "team.ready.copy"),
        onSelect: () => void onCopy(now.link),
      },
    ];
    // A resend is on its way and ends this link: nobody may still send it out.
    return busy
      ? ways.map(({ icon, label }) => ({ icon, label, disabled: true, onSelect: () => undefined }))
      : ways;
  }

  const isReady = step === "ready" && made !== null;
  return {
    step,
    /** Nothing more to send here: the caller's Done. */
    isDone,
    ...headOf(state, invite, timeZone),
    /** Back to the ready step, whose link still works. */
    onBack: step === "again" && made && !busy ? () => set({ step: "ready", failed: null }) : null,
    /** A waiting invite as it was opened, so it can still be canceled here. */
    isWaiting: step === "again" && made === null,
    form,
    errors: state.errors,
    /** Why the last send failed; what was typed stays. */
    failed: state.failed,
    ids: { name: `${id}-name`, contact: `${id}-contact` },
    /** Where the focus starts in this step; null: at its top. */
    startAt: () => field(step === "form" ? "name" : "contact"),
    businessName,
    defaultPercent,
    ready: isReady
      ? {
          name: made.invite.name,
          line: waitingUntil(made, timeZone),
          ways: waysOf(made),
          /** To copy by hand, when the browser refused. */
          link: state.copy === "refused" ? made.link : null,
        }
      : null,
    main: {
      label: t(step === "again" ? "team.again.send" : MAIN[form.channel]),
      onPress,
      busy,
    },
    onName: (name: string) => change({ name }, { name: undefined }),
    onChannel: (channel: InviteChannel) => change({ channel }),
    onContact: (text: string) =>
      form.channel === "email"
        ? change({ email: text }, { email: undefined })
        : change({ phone: text }, { phone: undefined }),
    onPickDefault: () => change({ share: { kind: "default" } }),
    onPickCustom: () => {
      if (form.share.kind === "custom") return;
      change({ share: { kind: "custom", percent: defaultPercent ?? DEFAULT_TECH_PERCENT } });
    },
    onStep: (delta: number) => {
      if (form.share.kind !== "custom") return;
      change({ share: { kind: "custom", percent: stepPercent(form.share.percent, delta) } });
    },
    /** An empty form. The link is gone. */
    reset: () => {
      drop();
      setState(startOf(null));
    },
  };
}
