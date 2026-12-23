// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Mark as sent", "New version" and "Decided by hand".
// The send by email: agent-os/specs/2026-12-23-1332-estimate-approve-page (B333).
// The page on a test router with the real AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  check,
  estimate,
  failed,
  field,
  go,
  inCheck,
  newest,
  offlineFailure,
  open,
  pickWay,
  press,
  real,
  SENDING,
  sentTo,
  server,
  setUp,
  shown,
  tearDown,
  type,
  values,
  words,
  writes,
} from "../../../test/estimate-page.fake";
import { JobsPage } from "../jobs";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

/** The one line that says why nothing can be sent: it names the email and sending. */
const noEmailLine = () =>
  [...document.querySelectorAll("p, span, div")]
    .filter((one) => one.children.length === 0)
    .map(words)
    .find((text) => /email/i.test(text) && /send|sent/i.test(text));
const off = (name: string) => button(name)?.disabled;
/** Opens the job drawer on /jobs and answers its words. */
async function openJobDrawer() {
  await go("/jobs");
  const row = [...document.querySelectorAll("tbody tr, li")].find((one) =>
    words(one).includes("Sarah Miller"),
  );
  await press(row?.querySelector("button"));
  return words(document.querySelector('[role="dialog"]'));
}

describe("send by email", () => {
  it("Given a saved draft, when Send by email is pressed, then a check shows the total and says the customer gets an email with a link to approve or decline and that it can't be changed after; nothing is sent before Confirm", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);

    await press(button("Send by email"));

    expect(words(check())).toContain("$469.81");
    expect(words(check())).toMatch(/customer gets an email/i);
    expect(words(check())).toMatch(/link to approve or decline/i);
    expect(words(check())).not.toMatch(/no email/i);
    expect(words(check())).toMatch(/can.t be changed/i);
    expect(writes()).toEqual([]);
  });

  it("Given the check is confirmed, when sendEstimate answers, then the page is read only and shows Sent, the sent day and valid until in the business's time zone", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);
    await press(button("Send by email"));

    await press(inCheck("Confirm"));

    expect(sentTo("sendEstimate")).toHaveLength(1);
    expect(sentTo("sendEstimate")[0]).toMatchObject({
      params: { estimateId: newest().id },
      body: { businessId: A },
    });
    expect(shown()).toContain("Sent");
    expect(shown()).toContain("Dec 22");
    expect(shown()).toContain("Jan 21");
    expect(shown()).not.toMatch(/Dec 23|Jan 22/);
    const editable = [...document.querySelectorAll<HTMLInputElement>('[name="text"]')].filter(
      (one) => !one.readOnly && !one.disabled,
    );
    expect(editable).toEqual([]);
    expect(button("Save draft")).toBeUndefined();
  });

  it("Given a send that fails on the network, when Confirm is pressed again, then the check stayed open and the same Idempotency-Key goes out; if the first one had landed, the page shows Sent and sends nothing more", async () => {
    for (const landed of [false, true]) {
      server.estimates = [estimate()];
      server.sent = [];
      server.answers.sendEstimate = (input) => {
        if (landed) real("sendEstimate", input);
        return offlineFailure();
      };
      await open(EstimatePage);
      await press(button("Send by email"));
      await press(inCheck("Confirm"));
      expect(words(check())).toMatch(/try again/i);
      server.answers = {};

      await press(inCheck("Confirm"));

      const keys = sentTo("sendEstimate").map((one) => one.idempotencyKey);
      expect(keys).toHaveLength(landed ? 1 : 2);
      expect(new Set(keys).size).toBe(1);
      expect(check()).toBeNull();
      expect(button("Make a new version")).toBeDefined();
      expect(shown()).not.toMatch(/changed. Check/);
    }
  });

  it("Given unsaved changes, when Send by email is pressed, then the draft is saved first and the check shows the saved total; a failed save opens no check", async () => {
    server.estimates = [estimate()];
    server.answers.editEstimate = () => failed(422, "total_too_large");
    await open(EstimatePage);
    await type("price", "50");
    await press(button("Send by email"));
    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(check()).toBeNull();
    server.answers = {};

    await press(button("Send by email"));

    expect(sentTo("editEstimate")).toHaveLength(2);
    expect(words(check())).toContain("$480.63");
    expect(sentTo("sendEstimate")).toEqual([]);
  });

  it.each([
    [422, "no_business_address", /address/i],
    [429, "rate_limited", /Too many tries\. Try again later\./],
  ] as const)(
    "Given 422 no_business_address or 429 rate_limited (%i %s), when the send answers, then the check stays open with that reason and the draft stays",
    async (status, code, reason) => {
      server.estimates = [estimate()];
      server.answers.sendEstimate = () => failed(status, code);
      await open(EstimatePage);
      await press(button("Send by email"));

      await press(inCheck("Confirm"));

      expect(sentTo("sendEstimate")).toHaveLength(1);
      expect(check()).not.toBeNull();
      expect(words(check())).toMatch(reason);
      expect(words(check())).not.toContain("That didn't go through");
      await press(inCheck("Cancel"));
      expect(newest().status).toBe("draft");
      expect(button("Save draft")).toBeDefined();
      expect(values("text")[0]).toBe("Rekey cylinder");
    },
  );

  it("Given a customer with no email, when the draft shows, then Send by email is off, the line says to add one, and by hand still works; a 422 no_customer_email shows the same line", async () => {
    server.estimates = [estimate()];
    server.email = null;
    await open(EstimatePage);
    const line = noEmailLine();
    expect(line).toMatch(/add one to send the estimate/i);
    expect(off("Send by email")).toBe(true);
    expect(off("Mark approved")).toBe(false);
    expect(off("Mark declined")).toBe(false);
    await press(button("Mark approved"));
    expect(check()).not.toBeNull();
    await press(inCheck("Cancel"));
    server.email = "sarah.miller@example.com";
    server.answers.sendEstimate = () => failed(422, "no_customer_email");
    await open(EstimatePage);

    await press(button("Send by email"));
    await press(inCheck("Confirm"));

    expect(shown()).toContain(line);
  });

  it("Given a draft with no lines, when the page shows, then Send by email and both by hand buttons are off", async () => {
    server.estimates = [estimate({ lines: [] })];

    await open(EstimatePage);

    expect(off("Send by email")).toBe(true);
    expect(off("Mark approved")).toBe(true);
    expect(off("Mark declined")).toBe(true);
  });

  it("Given the page and the check, when any text is read, then it never says to mark as sent or that no email goes out", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);

    await press(button("Send by email"));

    expect(check()).not.toBeNull();
    expect(`${shown()} ${words(check())}`).not.toMatch(/mark .*as sent|no email goes out/i);
  });
});

describe("new version", () => {
  it('Given a sent, declined or expired estimate, when Make a new version is pressed, then reviseEstimate is sent and the page shows the new draft\'s form with the same number and "Version 2"', async () => {
    for (const status of ["sent", "declined", "expired"] as const) {
      const old = estimate({ status });
      server.estimates = [old];
      server.sent = [];
      await open(EstimatePage);

      await press(button("Make a new version"));

      expect(sentTo("reviseEstimate")).toHaveLength(1);
      expect(sentTo("reviseEstimate")[0]?.params).toEqual({ estimateId: old.id });
      expect(shown()).toContain("E-1007");
      expect(shown()).toContain("Version 2");
      expect(field("text").value).toBe("Rekey cylinder");
      expect(button("Save draft")).toBeDefined();
    }
  });

  it("Given a version 2 draft whose version 1 is sent, when the page shows, then a line says version 1 still stands until this one is sent", async () => {
    const first = estimate({ status: "sent" });
    server.estimates = [first, estimate({ version: 2, previousVersionId: first.id })];

    await open(EstimatePage);

    expect(shown()).toMatch(/version 1 .*until this one is sent/i);
  });

  it("Given a version 2 draft whose version 1 was approved, when the page or the card shows, then it shows version 1, Approved, with no actions", async () => {
    const first = estimate({ status: "approved", decidedAt: "2026-12-22T19:00:00.000Z" });
    server.estimates = [
      first,
      estimate({
        version: 2,
        previousVersionId: first.id,
        lines: [{ text: "Other", quantity: 1, unitCents: 100 }],
      }),
    ];

    await open(EstimatePage, undefined, JobsPage);

    expect(shown()).toContain("Approved");
    expect(shown()).toContain("$469.81");
    for (const name of [...SENDING, "Make a new version"]) expect(button(name)).toBeUndefined();
    const drawer = await openJobDrawer();
    expect(drawer).toContain("Approved");
    expect(drawer).toContain("$469.81");
    expect(drawer).toContain("View estimate");
    expect(drawer).not.toContain("Edit estimate");
  });

  it("Given a 409 not_newest or estimate_draft, when a new version is asked, then the page reads the newest one and shows it", async () => {
    for (const code of ["not_newest", "estimate_draft"]) {
      const first = estimate({ status: "sent" });
      server.estimates = [first];
      server.answers.reviseEstimate = () => {
        server.estimates.push(
          estimate({ version: 2, previousVersionId: first.id, note: "From elsewhere" }),
        );
        return failed(409, code);
      };
      await open(EstimatePage);

      await press(button("Make a new version"));

      expect(shown()).toContain("Version 2");
      expect(values("note")).toEqual(["From elsewhere"]);
    }
  });
});

describe("decided by hand", () => {
  it("Given a draft with lines, a sent or an expired estimate, when Mark approved is pressed, then the check shows the total, says it becomes the job's price and can't be undone, and Confirm is off until By phone, In person or By message is picked", async () => {
    for (const status of ["draft", "sent", "expired"] as const) {
      server.estimates = [estimate({ status })];
      await open(EstimatePage);

      await press(button("Mark approved"));

      expect(words(check())).toContain("$469.81");
      expect(words(check())).toMatch(/job.s price/i);
      expect(words(check())).toMatch(/can.t be undone/i);
      expect(inCheck("Confirm")?.disabled).toBe(true);
      for (const way of ["By phone", "In person", "By message"]) {
        expect(words(check())).toContain(way);
      }
      await pickWay("In person");
      expect(inCheck("Confirm")?.disabled).toBe(false);
      await press(inCheck("Cancel"));
    }
    expect(writes()).toEqual([]);
  });

  it("Given the check is confirmed, when it is sent, then decideEstimateByHand holds the decision, the way picked, the totalCents and the updatedAt of the estimate that the check showed, and one Idempotency-Key", async () => {
    server.estimates = [estimate({ status: "sent" })];
    await open(EstimatePage);
    await press(button("Mark approved"));
    await pickWay("By message");
    const seenAt = server.estimates[0]?.updatedAt;

    await press(inCheck("Confirm"));

    expect(sentTo("decideEstimateByHand")).toHaveLength(1);
    const [sent] = sentTo("decideEstimateByHand");
    expect(sent?.body).toEqual({
      businessId: A,
      decision: "approved",
      how: "message",
      totalCents: 46_981,
      updatedAt: seenAt,
    });
    expect(sent?.idempotencyKey).toBeTruthy();
  });

  it("Given an approval, when it answers, then the page shows Approved, the day and how, and the job drawer shows the new price", async () => {
    server.estimates = [estimate({ status: "sent" })];
    await open(EstimatePage, undefined, JobsPage);
    await press(button("Mark approved"));
    await pickWay("By phone");

    await press(inCheck("Confirm"));

    expect(shown()).toContain("Approved");
    expect(shown()).toContain("Dec 22");
    expect(shown()).toMatch(/by phone/i);
    const drawer = await openJobDrawer();
    expect(drawer).toContain("Quote");
    expect(drawer).toContain("$469.81");
    expect(drawer).not.toContain("$130");
  });

  it("Given Mark declined is confirmed, when it answers, then the page shows Declined with the day and how, and offers Make a new version", async () => {
    server.estimates = [estimate({ status: "sent" })];
    await open(EstimatePage);
    await press(button("Mark declined"));
    await pickWay("In person");

    await press(inCheck("Confirm"));

    expect(sentTo("decideEstimateByHand")[0]?.body).toMatchObject({ decision: "declined" });
    expect(shown()).toContain("Declined");
    expect(shown()).toContain("Dec 22");
    expect(shown()).toMatch(/in person/i);
    expect(button("Make a new version")).toBeDefined();
    expect(button("Mark approved")).toBeUndefined();
  });
});
