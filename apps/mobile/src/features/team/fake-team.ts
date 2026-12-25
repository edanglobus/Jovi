// Data and a fake API for the Team and invite tests (B480). Now is 9:00 PM, Tuesday Dec 22 2026 in
// Chicago, already Dec 23 in UTC, so a day read in the wrong time zone shows.
import type { ApiResult, PendingInvite, RouteContract, TeamMember } from "@jovi/shared";

export const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
export const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
export const LUIS_INVITE = "0193b6a0-7c00-7000-8000-0000000000f1";
export const TOM_INVITE = "0193b6a0-7c00-7000-8000-0000000000f2";
export const NOW = new Date("2026-12-23T03:00:00.000Z");
export const ZONE = "America/Chicago";
export const BUSINESS_NAME = "Bright Home Services";
export const LUIS_PHONE = "+15125550163";
export const LUIS_EMAIL = "luis@example.com";
export const TOM_EMAIL = "tom@example.com";
/** Dec 29 in Chicago, Dec 30 in UTC. */
const IN_A_WEEK = "2026-12-30T03:00:00.000Z";

export const linkOf = (n: number) =>
  `https://app.example.com/join#t=k7Qx9_link${n}_abc-123k7Qx9_abc-123k7Qx9_abc`;

/** Luis, invited by WhatsApp just now. */
export const luisInvite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: LUIS_INVITE,
  name: "Luis Perez",
  phone: LUIS_PHONE,
  email: null,
  channel: "whatsapp",
  techPercent: 35,
  sentAt: NOW.toISOString(),
  expiresAt: IN_A_WEEK,
  expired: false,
  ...parts,
});

/** Tom, invited by email on Dec 14 (Chicago); the link expired on Dec 21. */
export const tomInvite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: TOM_INVITE,
  name: "Tom Nguyen",
  phone: null,
  email: TOM_EMAIL,
  channel: "email",
  techPercent: 35,
  sentAt: "2026-12-15T03:00:00.000Z",
  expiresAt: "2026-12-22T03:00:00.000Z",
  expired: true,
  ...parts,
});

export const member = (n: number, parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: `0193b6a0-7c00-7000-8000-0000000000a${n}`,
  name: "Dani Reyes",
  phone: "+15125550142",
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: null,
  percentInUse: 35,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});
export const avi = member(0, { name: "Avi Cohen", roleKey: "owner", manages: true });
export const dani = member(1);
export const mike = member(2, { name: "Mike Tan", phone: "+15125550178" });
export const carlos = member(3, {
  name: "Carlos Mendez",
  phone: "+15125550119",
  techPercent: 40,
  percentInUse: 40,
});

type Answer = ApiResult<unknown>;
export const ok = (value: unknown = {}): Answer => ({ ok: true, value });
export const fail = (code: string, status = 400): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
/** What the API client gives when no answer came. */
export const noAnswer = (): Answer => ({
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
});

/** What createInvite and resendInvite answer; `n` gives each its own id and link. */
export function made(
  n: number,
  to: { channel: "text" | "whatsapp" | "email"; phone?: string; email?: string },
  parts: { emailSent?: boolean; name?: string } = {},
): Answer {
  return ok({
    invite: {
      id: `0193b6a0-7c00-7000-8000-0000000001f${n}`,
      businessId: BUSINESS,
      name: parts.name ?? "Luis Perez",
      channel: to.channel,
      phone: to.phone ?? null,
      email: to.email ?? null,
      techPercent: 35,
      expiresAt: IN_A_WEEK,
    },
    token: linkOf(n).split("#t=")[1],
    link: linkOf(n),
    ...(to.channel === "email" && { emailSent: parts.emailSent ?? true }),
  });
}
export const madeId = (n: number) => `0193b6a0-7c00-7000-8000-0000000001f${n}`;

interface Input {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}

/** Answers each route from its queue; the last answer repeats. A body the contract refuses throws. */
export function fakeCall(answers: Record<string, (Answer | Promise<Answer>)[]>) {
  const sent: { route: string; input: Input }[] = [];
  const queues = Object.fromEntries(Object.entries(answers).map(([id, list]) => [id, [...list]]));
  const call = async (route: RouteContract, input: Input) => {
    sent.push({ route: route.id, input });
    if (route.body && !route.body.safeParse(input.body).success) {
      throw new Error(`the contract refuses this body of ${route.id}`);
    }
    const queue = queues[route.id] ?? [];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (!next) throw new Error(`no answer for ${route.id}`);
    return next;
  };
  return {
    call: call as never,
    sent,
    routes: () => sent.map(({ route }) => route),
    bodies: (route: string) =>
      sent.filter((one) => one.route === route).map(({ input }) => input.body),
  };
}

/** An answer the test gives later. */
export function later() {
  let answer: (result: Answer) => void = () => undefined;
  const promise = new Promise<Answer>((resolve) => {
    answer = resolve;
  });
  return { promise, answer };
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
