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
  type PendingInvite,
  type ResendEnd,
  resendEnd,
  resendInvite,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { t } from "../../i18n";
import { EMPTY, type InviteState, type MadeInvite, type WayKey } from "./invite-state";
import {
  cancelFailure,
  createFailure,
  endText,
  type InviteFacts,
  inviteMessage,
  inviteView,
  lateFailure,
  NOT_OPENED,
} from "./invite-view";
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
/** What a failure means for the invite; a 404 of a new one is the business, so the access is gone. */
function endOf(call: Call, code: string): ResendEnd | null {
  const how = resendEnd(code);
  return call === "create" && how === "gone" ? "refused" : how;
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
  const { businessId, facts, mayManage } = options;
  const listeners = new Set<() => void>();
  /** The opened invite's id was used up by a resend or a cancel. */
  let isOpenedOver = false;
  let isOnScreen = false;
  /** One per time on screen: an answer for an older one is late. */
  let visit = 0;
  let isClosing = false;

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
    set({ ...EMPTY, step: "refused" });
    readAgain();
  };
  /** The old link and id may be dead: neither may be used again. */
  const end = (how: Exclude<ResendEnd, "refused">) => {
    const { name } = state;
    set({ ...EMPTY, step: "ended", name, failed: endText(how, name) });
  };
  const close = () => {
    // A second press while it closes would take away the page under the sheet.
    if (isClosing) return;
    isClosing = true;
    options.close();
  };

  /** Hands words to another app; a refusal shows its line, unless the sheet moved on. */
  async function handOver(open: Promise<unknown>, line: string): Promise<void> {
    const mine = visit;
    const { made } = state;
    try {
      await open;
    } catch {
      if (isOnScreen && mine === visit && state.made === made) set({ failed: line });
    }
  }

  const messageOf = (made: MadeInvite) => inviteMessage(facts().businessName, made.link);
  const appUrl = (made: MadeInvite, channel: InviteChannel) =>
    inviteAppUrl(channel, made.phone, messageOf(made));
  const openApp = (url: string, channel: InviteChannel) =>
    handOver(options.openUrl(url), t(NOT_OPENED[channel]));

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

  async function send(ask: Ask): Promise<void> {
    if (state.busy) return;
    if (!mayManage()) {
      refuse();
      return;
    }
    const mine = visit;
    set({ busy: "send", errors: {}, failed: null });
    const answer = await call(ask);
    const isLate = !isOnScreen || mine !== visit;
    if (answer.ok) {
      if (ask.kind === "resend") isOpenedOver = true;
      await onMade(answer.value, ask, isLate);
      return;
    }
    onFailed(answer.error.code, ask, isLate);
  }

  type Answer = Extract<Awaited<ReturnType<typeof call>>, { ok: true }>["value"];
  async function onMade(answer: Answer, ask: Ask, isLate: boolean): Promise<void> {
    const { invite, link, emailSent } = answer;
    const channel = invite.channel ?? ask.contact.channel;
    const isEmailOut = channel !== "email" || emailSent !== false;
    readAgain();
    if (isLate) {
      set({ busy: null });
      if (!isEmailOut) tellLate(t("team.late.send"), t("team.late.email"));
      return;
    }
    if (!mayManage()) {
      refuse();
      return;
    }
    const { id, name, phone, email, expiresAt } = invite;
    const made = { id, name, channel, phone, email, expiresAt, link, isEmailOut };
    set({ ...EMPTY, step: "ready", name, made });
    const url = appUrl(made, channel);
    if (url) await openApp(url, channel);
  }

  function onFailed(code: string, ask: Ask, isLate: boolean): void {
    const how = endOf(ask.kind, code);
    const isResendOver = ask.kind === "resend" && how !== null;
    if (isResendOver) isOpenedOver = true;
    if (isLate) {
      set({ busy: null });
      readAgain();
      if (how !== "refused") tellLate(t("team.late.send"), lateFailure(ask.kind, code));
      return;
    }
    if (how === "refused" || !mayManage()) {
      refuse();
      return;
    }
    if (isResendOver) end(how);
    else set({ busy: null, failed: createFailure(code) });
    // With no clear answer a new one may have been made.
    if (how !== null) readAgain();
  }

  function onCancelFailed(code: string, name: string, isLate: boolean): void {
    const how = endOf("cancel", code);
    const ended = how === "used" || how === "gone" ? how : null;
    if (ended) isOpenedOver = true;
    if (isLate) {
      set({ busy: null });
      if (how !== "refused") tellLate(t("team.late.cancel"), lateFailure("cancel", code));
    } else if (how === "refused" || !mayManage()) {
      refuse();
    } else {
      set({ busy: null, dialog: { failed: cancelFailure(code, name), ended } });
    }
    if (ended) readAgain();
  }

  /** The sheet is gone, so an alert says it, naming nobody. Not to someone who lost the access. */
  function tellLate(title: string, body: string): void {
    if (mayManage()) options.alert(title, body);
  }

  function pressForm(): Promise<void> | undefined {
    const name = state.name.trim();
    const contact = checkInviteContact(state);
    const errors = {
      name: name === "" ? t("team.invite.nameMissing") : undefined,
      ...contactErrors(contact),
    };
    if (!contact.ok || errors.name) {
      set({ errors, failed: null });
      return undefined;
    }
    const techPercent = state.share === "custom" ? state.percent : null;
    return send({ kind: "create", name, contact: contact.value, techPercent });
  }

  function pressAgain(): Promise<void> | undefined {
    const invite = state.made ?? state.waiting;
    if (!invite) return undefined;
    const contact = checkInviteContact(state);
    if (!contact.ok) {
      set({ errors: contactErrors(contact), failed: null });
      return undefined;
    }
    return send({ kind: "resend", id: invite.id, name: invite.name, contact: contact.value });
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
    async press(): Promise<void> {
      if (state.busy) return;
      if (state.step === "form") await pressForm();
      else if (state.step === "again") await pressAgain();
      else if (state.step === "ready") set(EMPTY);
    },
    /** A way of the ready step. */
    async way(key: WayKey): Promise<void> {
      const { made } = state;
      if (state.step !== "ready" || !made || state.busy) return;
      if (!mayManage()) {
        refuse();
        return;
      }
      set({ failed: null });
      if (key === "share") {
        await handOver(options.share({ message: messageOf(made) }), t("team.ready.noShare"));
        return;
      }
      const url = appUrl(made, key);
      if (url) {
        await openApp(url, key);
        return;
      }
      if (key === "email" && made.email !== null) {
        const contact = { channel: key, email: made.email };
        await send({ kind: "resend", id: made.id, name: made.name, contact });
        return;
      }
      set(askAgain(made, key));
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
    async confirmCancel(): Promise<void> {
      const { waiting, dialog, busy } = state;
      if (!waiting || !dialog || dialog.ended || busy) return;
      if (!mayManage()) {
        refuse();
        return;
      }
      const mine = visit;
      set({ busy: "cancel", dialog: { failed: null, ended: null } });
      const answer = await options.call(cancelInvite, {
        params: { inviteId: waiting.id },
        body: { businessId },
      });
      const isLate = !isOnScreen || mine !== visit;
      if (!answer.ok) {
        onCancelFailed(answer.error.code, waiting.name, isLate);
        return;
      }
      isOpenedOver = true;
      set({ busy: null });
      readAgain();
      if (!isLate) close();
    },
    /** The sheet is on screen. React can close and open it again with this same flow. */
    open(): void {
      isOnScreen = true;
      isClosing = false;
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
