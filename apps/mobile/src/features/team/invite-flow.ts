// The invite sheet's steps and calls (B480): the form, one waiting invite, the ready step. The join
// link lives only in here: never in a cache, a route, storage or a log, and it is not in the view.
// What each step says is in invite-view.ts; the API decides who may be invited.
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites
import {
  type ApiClient,
  cancelInvite,
  checkInviteContact,
  createInvite,
  DEFAULT_TECH_PERCENT,
  type InviteChannel,
  type InviteContact,
  inviteAppUrl,
  oneLine,
  type PendingInvite,
  type ResendEnd,
  resendEnd,
  resendInvite,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import { EMPTY, type InviteState, type MadeInvite, type WayKey } from "./invite-state";
import { endText, failureText, type InviteFacts, inviteMessage, inviteView } from "./invite-view";
import { phoneText, teamKey } from "./team";

type Reached = Pick<PendingInvite, "name" | "phone" | "email">;
/** The `again` step for this invite, by this way. */
const askAgain = (invite: Reached, channel: InviteChannel): Partial<InviteState> => ({
  step: "again",
  name: invite.name,
  channel,
  phone: phoneText(invite.phone),
  email: invite.email ?? "",
  errors: {},
  failed: null,
});

const MIN_PERCENT = 0;
const MAX_PERCENT = 100;

type Call = "create" | "resend" | "cancel";
type Ended = Exclude<ResendEnd, "refused">;
/**
 * What a failure means for the invite. A 404 of a new one is the business, so the access is gone; a
 * cancel with no clear answer may be tried again.
 */
function endOf(call: Call, code: string): ResendEnd | null {
  const how = resendEnd(code);
  if (call === "create" && how === "gone") return "refused";
  return call === "cancel" && how === "unsure" ? null : how;
}

type Ask =
  | { kind: "create"; name: string; contact: InviteContact; techPercent: number | null }
  | { kind: "resend"; id: string; name: string; contact: InviteContact };

export interface InviteFlowOptions {
  call: ApiClient["call"];
  client: Pick<QueryClient, "invalidateQueries">;
  businessId: string;
  /** The waiting invite that was opened; null: the form. */
  invite: PendingInvite | null;
  facts: () => InviteFacts;
  now: () => Date;
  /** Still the person who opened it, with team.manage in this business. */
  mayManage: () => boolean;
  openUrl: (url: string) => Promise<unknown>;
  share: (content: { message: string }) => Promise<unknown>;
  alert: (title: string, body: string) => void;
  close: () => void;
}

export function createInviteFlow(options: InviteFlowOptions) {
  const { businessId, facts } = options;
  const listeners = new Set<() => void>();
  /** The opened invite's id was used up by a resend or a cancel. */
  let isOpenedOver = false;
  let isOnScreen = false;
  /** One per time on screen: an answer for an older one is late. */
  let visit = 0;
  let isClosing = false;
  /** Refused while on screen: this phone's own word on the access can be older. */
  let isShut = false;
  const mayManage = () => !isShut && options.mayManage();

  const start = (): InviteState => {
    const { invite } = options;
    if (!invite) return EMPTY;
    if (isOpenedOver) {
      return { ...EMPTY, step: "ended", name: invite.name, failed: endText("gone", "") };
    }
    return { ...EMPTY, ...askAgain(invite, invite.channel ?? "text"), waiting: invite };
  };
  let state = start();

  const set = (next: Partial<InviteState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const readAgain = () => void options.client.invalidateQueries({ queryKey: teamKey(businessId) });

  /** Nothing personal stays, and Team under the sheet finds out by itself. */
  const refuse = () => {
    isShut = true;
    set({ ...EMPTY, step: "refused" });
    readAgain();
  };
  /** Before each call, and after its answer: the access can end at any time. */
  const isRefused = (): boolean => {
    if (mayManage()) return false;
    refuse();
    return true;
  };
  /** The old link and id may be dead: neither may be used again. */
  const end = (how: Ended) => {
    const { name } = state;
    set({ ...EMPTY, step: "ended", name, failed: endText(how, name) });
  };
  const close = () => {
    // A second press while it closes would take away the page under the sheet.
    if (isClosing) return;
    isClosing = true;
    options.close();
  };

  /** Asked after an answer: was the sheet closed since? */
  function lateSinceNow(): () => boolean {
    const mine = visit;
    return () => !isOnScreen || mine !== visit;
  }

  /** Hands words to another app; a refusal shows its line, unless the sheet moved on. */
  function handOver(open: Promise<unknown>, line: string): Promise<unknown> {
    const isLate = lateSinceNow();
    const { made } = state;
    return open.catch(() => {
      if (!isLate() && state.made === made) set({ failed: line });
    });
  }

  const messageOf = (made: MadeInvite) => inviteMessage(facts().businessName, made.link);
  const appUrl = (made: MadeInvite, channel: InviteChannel) =>
    inviteAppUrl(channel, made.phone, messageOf(made));
  const openApp = (url: string, channel: InviteChannel) =>
    handOver(
      options.openUrl(url),
      t(channel === "text" ? "team.ready.noMessages" : "team.ready.noWhatsapp"),
    );

  function call(ask: Ask) {
    if (ask.kind === "resend") {
      return options.call(resendInvite, {
        params: { inviteId: ask.id },
        body: { businessId, ...ask.contact },
      });
    }
    const { name, contact, techPercent } = ask;
    return options.call(createInvite, {
      body: { businessId, name, ...contact, ...(techPercent !== null && { techPercent }) },
    });
  }

  function send(ask: Ask): Promise<unknown> | undefined {
    if (state.busy || isRefused()) return undefined;
    const isLate = lateSinceNow();
    set({ busy: "send", errors: {}, failed: null });
    return call(ask).then((answer) => {
      if (!answer.ok) return onFailed(answer.error.code, ask.kind, isLate());
      if (ask.kind === "resend") isOpenedOver = true;
      return onMade(answer.value, ask, isLate());
    });
  }

  type Answer = Extract<Awaited<ReturnType<typeof call>>, { ok: true }>["value"];
  function onMade(answer: Answer, ask: Ask, isLate: boolean): Promise<unknown> | undefined {
    const { invite, link, emailSent } = answer;
    const channel = invite.channel ?? ask.contact.channel;
    const isEmailOut = channel !== "email" || emailSent !== false;
    readAgain();
    if (isLate) {
      set({ busy: null });
      if (!isEmailOut) tellLate(t("team.late.send"), t("team.late.email"));
      return undefined;
    }
    if (isRefused()) return undefined;
    const { id, name, phone, email, expiresAt } = invite;
    const made = { id, name, channel, phone, email, expiresAt, link, isEmailOut };
    set({ ...EMPTY, step: "ready", name, made });
    const url = appUrl(made, channel);
    return url ? openApp(url, channel) : undefined;
  }

  function onFailed(code: string, call: Call, isLate: boolean): void {
    const how = endOf(call, code);
    // A new invite has no old one to end.
    const over = call === "create" || how === "refused" ? null : how;
    if (over) isOpenedOver = true;
    if (isLate) tellLateFailure(code, call, how);
    else if (how === "refused") refuse();
    else if (!isRefused()) showFailure(code, call, over);
    // Who waits may have changed, or nobody can tell.
    if (how !== null || isLate) readAgain();
  }

  function tellLateFailure(code: string, call: Call, how: ResendEnd | null): void {
    set({ busy: null });
    if (how === "refused") return;
    const why = how && call !== "create" ? endText(how, "") : failureText(call, code);
    tellLate(
      t(call === "cancel" ? "team.late.cancel" : "team.late.send"),
      how === "used" ? t("team.late.used") : why,
    );
  }

  /** `cancel` fails in its dialog, the others in the sheet. */
  function showFailure(code: string, call: Call, over: Ended | null): void {
    if (over && call !== "cancel") {
      end(over);
      return;
    }
    const failed = over ? endText(over, state.name) : failureText(call, code);
    set({ busy: null, ...(call === "cancel" ? { dialog: { failed, ended: over } } : { failed }) });
  }

  /** The sheet is gone, so an alert says it, naming nobody. Not to someone who lost the access. */
  function tellLate(title: string, body: string): void {
    if (mayManage()) options.alert(title, body);
  }

  /** The main button of the form, and of `again` for the invite it is about. */
  function pressSend(invite: { id: string; name: string } | null): Promise<unknown> | undefined {
    const name = oneLine(state.name);
    const contact = checkInviteContact(state);
    const errors = {
      name: invite === null && name === "" ? t("team.invite.nameMissing") : undefined,
      ...contactErrors(contact),
    };
    if (!contact.ok || errors.name) {
      set({ errors, failed: null });
      return undefined;
    }
    if (invite) {
      return send({ kind: "resend", id: invite.id, name: invite.name, contact: contact.value });
    }
    const techPercent = state.share === "custom" ? state.percent : null;
    return send({ kind: "create", name, contact: contact.value, techPercent });
  }

  return {
    state: () => state,
    view: () => inviteView(state, { ...facts(), now: options.now(), canManage: mayManage() }),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setName: (name: string) => set({ name, errors: { ...state.errors, name: undefined } }),
    setContact(text: string) {
      const field = state.channel === "email" ? "email" : "phone";
      set({ [field]: text, errors: { ...state.errors, [field]: undefined } });
    },
    pickChannel: (channel: InviteChannel) => set({ channel }),
    pickShare(share: "follow" | "custom") {
      const percent = state.percent ?? facts().defaultPercent ?? DEFAULT_TECH_PERCENT;
      set(share === "custom" ? { share, percent } : { share });
    },
    stepShare(by: 1 | -1) {
      if (state.percent === null) return;
      set({ percent: Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, state.percent + by)) });
    },
    /** The main button. */
    press(): Promise<unknown> | undefined {
      if (state.busy) return undefined;
      if (state.step === "form") return pressSend(null);
      if (state.step === "again") return pressSend(state.made ?? state.waiting);
      if (state.step === "ready") set(EMPTY);
      return undefined;
    },
    /** A way of the ready step. */
    way(key: WayKey): Promise<unknown> | undefined {
      const { made } = state;
      if (state.step !== "ready" || !made || state.busy || isRefused()) return undefined;
      set({ failed: null });
      if (key === "share") {
        return handOver(options.share({ message: messageOf(made) }), t("team.ready.noShare"));
      }
      const url = appUrl(made, key);
      if (url) return openApp(url, key);
      if (key === "email" && made.email !== null) {
        const contact = { channel: key, email: made.email };
        return send({ kind: "resend", id: made.id, name: made.name, contact });
      }
      set(askAgain(made, key));
      return undefined;
    },
    /** The link beside the title: Back to a live link, else it closes the sheet. */
    headPress(): void {
      if (state.step !== "again" || !state.made) close();
      else if (!state.busy) set({ step: "ready", errors: {}, failed: null });
    },
    askCancel(): void {
      if (state.step !== "again" || !state.waiting || state.busy) return;
      set({ dialog: { failed: null, ended: null } });
    },
    keepInvite(): void {
      if (state.busy) return;
      const ended = state.dialog?.ended;
      if (ended) end(ended);
      else set({ dialog: null });
    },
    confirmCancel(): Promise<unknown> | undefined {
      const { waiting, dialog, busy } = state;
      if (!waiting || !dialog || dialog.ended || busy || isRefused()) return undefined;
      const isLate = lateSinceNow();
      set({ busy: "cancel", dialog: { failed: null, ended: null } });
      const input = { params: { inviteId: waiting.id }, body: { businessId } };
      return options.call(cancelInvite, input).then((answer) => {
        if (!answer.ok) return onFailed(answer.error.code, "cancel", isLate());
        isOpenedOver = true;
        // The sheet shows a moment more while it closes: nothing in it may use the dead id.
        set({ ...EMPTY, step: "ended", name: state.name });
        readAgain();
        return isLate() ? undefined : close();
      });
    },
    /** A read said the access is gone. */
    refuse,
    /** The sheet is on screen. React can close and open it again with this same flow. */
    open(): void {
      isOnScreen = true;
      isClosing = false;
      isShut = false;
      visit += 1;
      set({ ...start(), busy: state.busy });
    },
    /** The sheet was closed: the link goes; a call on its way goes on. */
    leave(): void {
      isOnScreen = false;
      set({ ...start(), busy: state.busy });
    },
  };
}

function contactErrors(contact: ReturnType<typeof checkInviteContact>) {
  if (contact.ok) return {};
  return contact.error === "phone_invalid"
    ? { phone: t("team.invite.phoneInvalid") }
    : { email: t("team.invite.emailInvalid") };
}

export type InviteFlow = ReturnType<typeof createInviteFlow>;
