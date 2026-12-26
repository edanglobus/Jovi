// Spec: agent-os/specs/2026-12-24-0731-web-invite-rules (B554), Red: the Team page follows the invite
// rules of `@jovi/shared`. The mock gives one shared rule another answer, so a copy in the web would
// show. A file of its own: no other test sees the mock. The API is a fake (test/invites.fake.ts).
import {
  checkInviteContact,
  err,
  inviteAppUrl,
  inviteDaysLeft,
  inviteWays,
  isInviteExpired,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUTTONS,
  inviteLuis,
  note,
  openWaiting,
  panel,
  panelTitle,
  panelWords,
  setUp,
  tearDown,
  waitingRow,
} from "../../../test/invite-panel.fake";
import { waitingInvite } from "../../../test/invites.fake";
import { sentTo, words } from "../../../test/jobs-page.fake";
import { openPage } from "../../../test/people-panel.fake";

vi.mock("@jovi/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@jovi/shared")>();
  return {
    ...real,
    checkInviteContact: vi.fn(real.checkInviteContact),
    inviteAppUrl: vi.fn(real.inviteAppUrl),
    inviteDaysLeft: vi.fn(real.inviteDaysLeft),
    inviteWays: vi.fn(real.inviteWays),
    isInviteExpired: vi.fn(real.isInviteExpired),
  };
});
vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(() => {
  tearDown();
  // Back to the real rules.
  for (const rule of [
    checkInviteContact,
    inviteAppUrl,
    inviteDaysLeft,
    inviteWays,
    isInviteExpired,
  ]) {
    vi.mocked(rule).mockReset();
  }
});

describe("the waiting list", () => {
  it("Given the shared `inviteDaysLeft` and `isInviteExpired` answer something else, then the waiting rows show that answer", async () => {
    // Open, with 5 days left by the real rules.
    waitingInvite();
    vi.mocked(inviteDaysLeft).mockReturnValue(42);

    await openPage("/team");
    const days = words(waitingRow("Luis Perez"));
    vi.mocked(isInviteExpired).mockReturnValue(true);
    await openPage("/team");
    const expired = words(waitingRow("Luis Perez"));

    expect({ days, expired }).toEqual({
      days: expect.stringContaining("42 days left"),
      expired: expect.stringContaining("WhatsApp, expired"),
    });
  });

  it("Given the shared `isInviteExpired` answers something else, then the line of an open waiting invite follows it", async () => {
    waitingInvite();
    vi.mocked(isInviteExpired).mockReturnValue(true);
    await openPage("/team");

    await openWaiting("Luis Perez");

    expect(panelTitle()).toBe("Luis Perez");
    expect(panelWords()).toContain("The link expired on Dec 27.");
  });
});

describe("the invite form", () => {
  it.each([
    ["Text", "Mobile phone", "phone_invalid", "Check the phone number and its country"],
    ["Email", "Email", "email_invalid", "Check the email"],
  ] as const)(
    "Given the shared `checkInviteContact` refuses a contact, then `checkInvite` shows that field's line and sends nothing (%s)",
    async (way, label, reason, line) => {
      vi.mocked(checkInviteContact).mockReturnValue(err(reason));

      // A contact the real rule takes.
      await inviteLuis(way);

      expect(sentTo("createInvite")).toEqual([]);
      expect(note(label)).toContain(line);
    },
  );

  it("Given the shared `inviteWays` and `inviteAppUrl` answer something else, then the ready step shows those ways in that order, with that address", async () => {
    vi.mocked(inviteWays).mockReturnValue(["email", "whatsapp", "text"]);
    vi.mocked(inviteAppUrl).mockImplementation((channel) =>
      channel === "email" ? null : `sms:+10000000000?&body=${channel}`,
    );

    await inviteLuis("Text");

    const names = ["Send by email", "Send on WhatsApp", `${BUTTONS.Text} again`];
    const ways = [...(panel()?.querySelectorAll("a, button") ?? [])]
      .filter((one) => names.includes(words(one)))
      .map((one) => [words(one), one.getAttribute("href")]);
    expect(ways).toEqual([
      ["Send by email", null],
      ["Send on WhatsApp", "sms:+10000000000?&body=whatsapp"],
      ["Open Messages again", "sms:+10000000000?&body=text"],
    ]);
  });
});
