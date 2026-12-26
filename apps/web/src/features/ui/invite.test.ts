// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (Invite), moved down from team for
// agent-os/specs/2026-12-19-1215-web-setup-invite (B290), three ways since
// agent-os/specs/2026-12-23-0045-web-invite-form-panel (B479). The invite's checks, words and calls.
// Assumed shape of the form: `{ name, channel, phone, email, share: ShareChoice }`; `checkInvite` gives
// the body without the business, or each wrong field's line; `inviteMessage(businessName | null, link)`.
// No network: getApi is a fake.
import { createInvite, getBusinessSplit, INVITE_NAME_MAX, type InviteChannel } from "@jovi/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkInvite,
  EMPTY_INVITE,
  type InviteForm,
  inviteErrorText,
  inviteMessage,
  isRefused,
  readSplit,
  sendInvite,
} from "./invite";

const calls = vi.hoisted(() => [] as { route: unknown; input: unknown }[]);
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: unknown, input: unknown) => {
      calls.push({ route, input });
      return { ok: true, value: {} };
    },
  }),
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const LINK = "https://app.example.com/join#t=k7Qx9";

beforeEach(() => {
  calls.length = 0;
});

const form = (parts: Partial<InviteForm> = {}): InviteForm => ({
  ...EMPTY_INVITE,
  name: "Luis Perez",
  phone: "512-555-0163",
  email: "Luis@Example.com",
  ...parts,
});

describe("invite form", () => {
  it("Given the name limit the fields use, then it is the API's: 80 fits, 81 is refused", () => {
    const body = (name: string) => ({ businessId: A, phone: "+19295550133", name });

    const atMax = createInvite.body?.safeParse(body("a".repeat(INVITE_NAME_MAX)));
    const over = createInvite.body?.safeParse(body("a".repeat(INVITE_NAME_MAX + 1)));

    expect(INVITE_NAME_MAX).toBe(80);
    expect(atMax?.success).toBe(true);
    expect(over?.success).toBe(false);
  });

  it("Given an empty form, then Text and Business default are picked and nothing is typed", () => {
    expect(EMPTY_INVITE).toEqual({
      name: "",
      channel: "text",
      phone: "",
      email: "",
      share: { kind: "default" },
    });
  });

  it.each([
    ["text", { channel: "text", phone: "+15125550163" }],
    ["whatsapp", { channel: "whatsapp", phone: "+15125550163" }],
    ["email", { channel: "email", email: "luis@example.com" }],
  ] as [InviteChannel, object][])(
    "Given a typed phone and a typed email, when it is checked, then only the one of the picked way is sent (%s)",
    (channel, contact) => {
      const checked = checkInvite(form({ channel, name: " Luis Perez " }));

      expect(checked).toEqual({ ok: true, invite: { ...contact, name: "Luis Perez" } });
    },
  );

  it('Given Business default, when sent, then no `techPercent` is sent; given "Only for Luis" at 0, 41 or 100, then that number is', () => {
    const shares = [0, 41, 100].map((percent) => ({ kind: "custom", percent }) as const);

    const byDefault = checkInvite(form({ share: { kind: "default" } }));
    const own = shares.map((share) => checkInvite(form({ share })));

    expect(byDefault.ok && "techPercent" in byDefault.invite).toBe(false);
    expect(byDefault.ok).toBe(true);
    expect(own.map((one) => one.ok && one.invite.techPercent)).toEqual([0, 41, 100]);
  });

  it("Given an empty name and a bad phone or email, when it is checked, then each field says so, and the field of the other way says nothing", () => {
    const typed = { name: "  ", phone: "555-01", email: "luis@" };

    const byText = checkInvite(form({ ...typed, channel: "text" }));
    const byEmail = checkInvite(form({ ...typed, channel: "email" }));

    expect(byText).toEqual({
      ok: false,
      errors: { name: "Add their name", phone: "Check the phone number and its country" },
    });
    expect(byEmail).toEqual({
      ok: false,
      errors: { name: "Add their name", email: expect.stringMatching(/email/i) },
    });
  });

  it("Given `already_member`, `rate_limited`, `validation_failed` or no answer, then its own line shows", () => {
    const codes = ["already_member", "rate_limited", "validation_failed", "service_unavailable"];

    const lines = codes.map((code) => inviteErrorText(code));

    expect(lines).toEqual([
      "This person is already on your team.",
      "Too many invite emails today. Send it by text or WhatsApp, or try tomorrow.",
      "Check the name and the phone or email.",
      "Check your connection and try again.",
    ]);
  });

  it("Given a 403 of any kind, `no_business` too, then access is gone; another failure is not that", () => {
    const codes = ["forbidden", "permission_denied", "no_business", "not_found", "rate_limited"];

    expect(codes.filter(isRefused)).toEqual(["forbidden", "permission_denied", "no_business"]);
  });

  it("Given the business's name, then the message names it and ends with the link; given it can't be read, then it reads \"Join our team on Servlex:\"", () => {
    const named = inviteMessage("Bright Home Services", LINK);
    const nameless = inviteMessage(null, LINK);

    expect(named).toBe(`Bright Home Services invited you to join the team on Servlex: ${LINK}`);
    expect(nameless).toBe(`Join our team on Servlex: ${LINK}`);
  });
});

describe("invite api", () => {
  it("Given a checked invite, when it is sent, then `POST /v1/invites` is sent once with the business id and its fields", async () => {
    const invite = { channel: "whatsapp", phone: "+15125550163", name: "Luis Perez" } as const;

    await sendInvite(A, invite);

    expect(calls).toEqual([{ route: createInvite, input: { body: { businessId: A, ...invite } } }]);
  });

  it("Given a business, when its default share is read, then only that business is asked", async () => {
    await readSplit(A);

    expect(calls).toEqual([{ route: getBusinessSplit, input: { params: { businessId: A } } }]);
  });
});
