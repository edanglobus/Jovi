// The invites of the fake API (B479), refusing as the real one does (identity.create_invite,
// resend_invite, cancel_invite): one open invite per phone or email, a resend makes a new invite with a
// new id and link and the old one is gone, 3 emails a day to one address. people-api.fake.ts adds the
// permission checks and reads every question and answer with the contract. No app imports. Never shipped.
import { INVITE_DAYS, type InviteChannel, type TeamMember, uuidv7 } from "@jovi/shared";
import { A, B, failed, ok } from "./jobs-page.fake";

type Input = Record<string, Record<string, unknown>>;
type Contact = { phone: string | null; email: string | null; channel: InviteChannel | null };
export type FakeInvite = Contact & {
  id: string;
  businessId: string;
  name: string;
  techPercent: number;
  sentAt: string;
  expiresAt: string;
  /** gone: canceled, or a newer invite took its place. */
  state: "open" | "used" | "gone";
  link: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const EMAILS_PER_ADDRESS = 3;
const inDays = (from: string, days: number) =>
  new Date(Date.parse(from) + days * DAY_MS).toISOString();

export const inviteWorld = {
  /** Every invite ever made, oldest first. */
  rows: [] as FakeInvite[],
  names: {} as Record<string, string>,
  /** The business default percent. */
  split: 35,
  /** The email provider is down: the invite is made, its email does not go out. */
  emailFails: false,
  emails: [] as string[],
};

/** Call before each test. */
export function fillInvites() {
  inviteWorld.rows = [];
  inviteWorld.names = { [A]: "Bright Home Services", [B]: "Lakeside Repairs" };
  inviteWorld.split = 35;
  inviteWorld.emailFails = false;
  inviteWorld.emails = [];
}

/** Each link holds this and nothing else on a page does. */
export const TOKEN_MARK = "one-time-token-that-only-the-link-may-hold";
let made = 0;
const newLink = () => {
  made += 1;
  return `https://app.example.com/join#t=${TOKEN_MARK}-${made}`;
};

export const LUIS_PHONE = "+15125550163";
export const TOM_EMAIL = "tom@example.com";

/** Puts a waiting invite in the list, as if made on an earlier visit. */
export function waitingInvite(parts: Partial<FakeInvite> = {}): FakeInvite {
  const sentAt = parts.sentAt ?? "2026-12-20T18:00:00.000Z";
  const row: FakeInvite = {
    id: uuidv7(),
    businessId: A,
    name: "Luis Perez",
    phone: LUIS_PHONE,
    email: null,
    channel: "whatsapp",
    techPercent: 35,
    sentAt,
    expiresAt: inDays(sentAt, INVITE_DAYS),
    state: "open",
    link: null,
    ...parts,
  };
  inviteWorld.rows.push(row);
  return row;
}
/** Tom's, by email on Dec 14: its link expired on Dec 21. */
export const tomsInvite = (parts: Partial<FakeInvite> = {}) =>
  waitingInvite({
    name: "Tom Nguyen",
    phone: null,
    email: TOM_EMAIL,
    channel: "email",
    sentAt: "2026-12-14T18:00:00.000Z",
    ...parts,
  });

const isExpired = (row: FakeInvite) => Date.parse(row.expiresAt) <= Date.now();

export function inviteAnswers(membersOf: (businessId: string) => TeamMember[]) {
  const contactOf = (body: Record<string, unknown>): Contact => ({
    phone: (body.phone as string | undefined) ?? null,
    email: (body.email as string | undefined) ?? null,
    channel: (body.channel as InviteChannel | undefined) ?? null,
  });
  const isMember = (businessId: string, to: Contact) =>
    membersOf(businessId).some(
      (one) =>
        one.active &&
        ((to.phone !== null && one.phone === to.phone) ||
          (to.email !== null && one.loginEmail === to.email)),
    );
  const isLimited = (to: Contact) =>
    to.channel === "email" &&
    inviteWorld.emails.filter((one) => one === to.email).length >= EMAILS_PER_ADDRESS;

  /** Saves an invite in place of the open one it replaces, and answers it with its link. */
  function make(row: Pick<FakeInvite, "businessId" | "name" | "techPercent"> & Contact) {
    for (const old of inviteWorld.rows) {
      const same =
        old.businessId === row.businessId &&
        ((row.phone !== null && old.phone === row.phone) ||
          (row.email !== null && old.email === row.email));
      if (same && old.state === "open") old.state = "gone";
    }
    const link = newLink();
    const saved = waitingInvite({ ...row, sentAt: new Date().toISOString(), link });
    if (row.channel === "email") inviteWorld.emails.push(String(row.email));
    const { id, businessId, name, techPercent, phone, email, channel, expiresAt } = saved;
    return ok({
      invite: { id, businessId, name, techPercent, phone, email, channel, expiresAt },
      token: link.split("#t=")[1],
      link,
      ...(channel === "email" && { emailSent: !inviteWorld.emailFails }),
    });
  }

  const find = ({ params, body }: Input) =>
    inviteWorld.rows.find(
      (one) => one.id === params?.inviteId && one.businessId === body?.businessId,
    );

  return {
    listInvites: ({ query }: Input) =>
      ok({
        invites: inviteWorld.rows
          .filter((one) => one.businessId === query?.businessId && one.state === "open")
          .sort((one, other) => Date.parse(other.sentAt) - Date.parse(one.sentAt))
          .map(({ businessId: _b, state: _s, link: _l, ...row }) => ({
            ...row,
            expired: isExpired({ ...row, businessId: _b, state: _s, link: _l }),
          })),
      }),
    createInvite: ({ body = {} }: Input) => {
      const to = contactOf(body);
      const businessId = String(body.businessId);
      if (isMember(businessId, to)) return failed("already_member");
      if (isLimited(to)) return failed("rate_limited");
      const techPercent = (body.techPercent as number | undefined) ?? inviteWorld.split;
      return make({ ...to, businessId, name: String(body.name), techPercent });
    },
    resendInvite: (input: Input) => {
      const old = find(input);
      if (!old || old.state === "gone") return failed("not_found");
      if (old.state === "used") return failed("invite_used");
      const { businessId, name, techPercent } = old;
      const asked = contactOf(input.body ?? {});
      const to = asked.channel === null ? old : asked;
      if (isMember(businessId, to)) return failed("already_member");
      if (isLimited(to)) return failed("rate_limited");
      old.state = "gone";
      const { phone, email, channel } = to;
      return make({ phone, email, channel, businessId, name, techPercent });
    },
    cancelInvite: (input: Input) => {
      const row = find(input);
      if (!row) return failed("not_found");
      if (row.state === "used") return failed("invite_used");
      row.state = "gone";
      return ok(undefined);
    },
  };
}
