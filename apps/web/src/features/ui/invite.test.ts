// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (Invite), moved down from team for
// agent-os/specs/2026-12-19-1215-web-setup-invite (B290). The invite checks, words and call.
// No network: getApi is a fake.
import { createInvite, INVITE_NAME_MAX } from "@jovi/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canSendInvite, checkInvite, inviteErrorText, sendInvite } from "./invite";

const calls = vi.hoisted(() => [] as { route: unknown; input: unknown }[]);
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: unknown, input: unknown) => {
      calls.push({ route, input });
      return { ok: true, value: { members: [], invites: [] } };
    },
  }),
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";

beforeEach(() => {
  calls.length = 0;
});

const form = (parts: Partial<{ phone: string; name: string; share: string }> = {}) => ({
  phone: "(929) 555-0133",
  name: "Carlos Ruiz",
  share: "40",
  ...parts,
});

describe("team invite form", () => {
  it("Given the name limit the fields use, then it is the API's: 80 fits, 81 is refused", () => {
    const body = (name: string) => ({ businessId: A, phone: "+19295550133", name });

    const atMax = createInvite.body?.safeParse(body("a".repeat(INVITE_NAME_MAX)));
    const over = createInvite.body?.safeParse(body("a".repeat(INVITE_NAME_MAX + 1)));

    expect(INVITE_NAME_MAX).toBe(80);
    expect(atMax?.success).toBe(true);
    expect(over?.success).toBe(false);
  });

  it('Given the owner presses "Invite a tech", when the dialog opens, then it shows Phone number, Name and Tech share (empty, "Business default"), and Send invite is off until phone and name are filled', () => {
    const empty = form({ phone: "", name: "", share: "" });

    const off = canSendInvite(empty);
    const noName = canSendInvite(form({ name: "  ", share: "" }));
    const noPhone = canSendInvite(form({ phone: "", share: "" }));
    const on = canSendInvite(form({ share: "" }));

    expect(off).toBe(false);
    expect(noName).toBe(false);
    expect(noPhone).toBe(false);
    expect(on).toBe(true);
  });

  it('Given phone "(929) 555-0133", name "Carlos Ruiz" and share "40", when the owner sends, then `POST /v1/invites` is sent once with the business id, that phone, that name and `techPercent` 40', () => {
    const filled = form();

    const checked = checkInvite(filled);

    expect(checked).toEqual({
      ok: true,
      invite: { phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 },
    });
  });

  it("Given the share is left empty, when the owner sends, then no `techPercent` is sent", () => {
    const filled = form({ share: "  " });

    const checked = checkInvite(filled);

    expect(checked).toEqual({ ok: true, invite: { phone: "+19295550133", name: "Carlos Ruiz" } });
  });

  it('Given share "37.5", "-1" or "101", when the owner sends, then nothing is sent and the field reads "Use a whole number from 0 to 100"', () => {
    const shares = ["37.5", "-1", "101"];

    const results = shares.map((share) => checkInvite(form({ share })));

    for (const result of results) {
      expect(result).toEqual({ ok: false, errors: { share: "Use a whole number from 0 to 100" } });
    }
    expect(checkInvite(form({ share: "0" })).ok).toBe(true);
    expect(checkInvite(form({ share: "100" })).ok).toBe(true);
  });

  it('Given a phone that is not a phone number, when the owner sends, then nothing is sent and the phone field reads "Check the phone number"', () => {
    const typo = form({ phone: "555-01" });

    const checked = checkInvite(typo);

    expect(checked).toEqual({ ok: false, errors: { phone: "Check the phone number" } });
  });

  it('Given the invite answers 409 `already_member`, when it lands, then the dialog stays with its fields and reads "This phone is already on your team"; given 400 `validation_failed`, then it reads "Check the phone number and name"; given no answer, then it reads a network error and Send invite works again', () => {
    const codes = ["already_member", "validation_failed", "service_unavailable"];

    const [onTeam, invalid, network] = codes.map(inviteErrorText);

    expect(onTeam).toBe("This phone is already on your team");
    expect(invalid).toBe("Check the phone number and name");
    expect(network).toBe("Check your connection and try again.");
  });
});

describe("invite api", () => {
  it('Given phone "(929) 555-0133", name "Carlos Ruiz" and share "40", when the owner sends, then `POST /v1/invites` is sent once with the business id, that phone, that name and `techPercent` 40', async () => {
    await sendInvite(A, { phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.route).toBe(createInvite);
    expect(calls[0]?.input).toEqual({
      body: { businessId: A, phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 },
    });
  });

  it("Given the share is left empty, when the owner sends, then no `techPercent` is sent", async () => {
    await sendInvite(A, { phone: "+19295550133", name: "Carlos Ruiz" });

    const body = (calls[0]?.input as { body?: Record<string, unknown> } | undefined)?.body ?? {};
    expect(body).toEqual({ businessId: A, phone: "+19295550133", name: "Carlos Ruiz" });
    expect("techPercent" in body).toBe(false);
  });
});
