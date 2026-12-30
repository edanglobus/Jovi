// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Send, Resend and new version" and "Decided by hand
// (owner)" (B485). The real page over a fake API; what is assumed of it is in fake-estimates.ts.
import type { Estimate } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, type Page, seen, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  asks,
  dialog,
  EMAIL,
  estimate,
  FAILED_AT,
  fakeApi,
  fillItem,
  hasFields,
  isOff,
  JOB,
  NOW,
  OWNER,
  openEstimate,
  pickWay,
  refused,
  TECH,
  twoVersions,
  type,
  valuesOf,
} from "./fake-estimates";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("./fake-estimates")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

let api: Api;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type Status = "draft" | "sent" | "declined" | "expired" | "approved";
const openAs = async (status: Status, parts: Parameters<typeof estimate>[0] = {}) => {
  api.world.estimates = [estimate({ status, ...parts })];
  return openEstimate();
};
const SENDS = ["Save draft", "Send by email", "Mark approved", "Mark declined"];

describe("send by email", () => {
  it("Given a draft with items, when Send by email is pressed, then a check shows the number and the saved total and says it can't be changed after; nothing is sent before it is confirmed", async () => {
    const page = await openAs("draft");

    await page.press("Send by email");
    const check = dialog(page);
    await page.press("Cancel");

    expect(check).toContain("E-1007");
    expect(check).toContain("$469.81");
    expect(check).toMatch(/can't be changed/);
    expect(asks(page)).toBe(false);
    expect(api.writes()).toEqual([]);
  });

  it("Given unsaved changes, when Send by email is pressed, then the draft is saved first and the check shows the saved total", async () => {
    const page = await openAs("draft");
    await type(page, "tax", "0");

    await page.press("Send by email");

    expect(api.writes().map(({ id }) => id)).toEqual(["editEstimate"]);
    expect(dialog(page)).toContain("$434.00");
  });

  it("Given a new estimate with an item, when Send by email is pressed, then it is made first and the check shows its number", async () => {
    const page = await openEstimate();
    await fillItem(page, "Rekey cylinder", "2", "45");

    await page.press("Send by email");

    expect(api.writes().map(({ id }) => id)).toEqual(["createEstimate"]);
    expect(dialog(page)).toContain("E-1007");
    expect(dialog(page)).toContain("$97.43");
  });

  it("Given unsaved changes, when Send by email is pressed and the save fails, then no check opens", async () => {
    api.routes.editEstimate = () => refused(422, "total_too_large");
    const page = await openAs("draft");
    await type(page, "note", "My words");

    await page.press("Send by email");

    expect(asks(page)).toBe(false);
    expect(api.sentTo("sendEstimate")).toEqual([]);
    expect(page.text()).toContain("The total is too high");
  });

  it("Given the check is confirmed, when `sendEstimate` answers, then the page is read only and shows Sent, the sent day and valid until in the business's time zone", async () => {
    const page = await openAs("draft");
    const { id, updatedAt } = api.newest();
    await page.press("Send by email");

    await page.press("Confirm");

    expect(api.writes()).toEqual([
      {
        id: "sendEstimate",
        input: {
          params: { estimateId: id },
          body: { businessId: A, updatedAt },
          idempotencyKey: expect.any(String),
        },
      },
    ]);
    expect(page.words()).toContain("Sent");
    expect(page.text()).toContain("Dec 22, 2026");
    expect(page.text()).toContain("Jan 21, 2027");
    expect([hasFields(page), asks(page), isOff(page, "Save draft")]).toEqual([
      false,
      false,
      undefined,
    ]);
  });

  it("Given a draft with no items, then Send by email is off, and Mark approved and Mark declined too", async () => {
    const page = await openAs("draft", { lines: [] });
    const saved = SENDS.slice(1).map((label) => isOff(page, label));
    await leave();
    api.world.estimates = [];
    const fresh = await openEstimate();

    expect(saved).toEqual([true, true, true]);
    expect(isOff(fresh, "Send by email")).toBe(true);
  });

  it.each([
    [422, "no_business_address", /business address/],
    [429, "rate_limited", /Too many tries\. Try again later\./],
  ])(
    "Given a %s `%s`, when the check is confirmed, then it stays open and says why",
    async (status, code, why) => {
      api.routes.sendEstimate = () => refused(status, code);
      const page = await openAs("draft");
      await page.press("Send by email");

      await page.press("Confirm");

      expect(asks(page)).toBe(true);
      expect(dialog(page)).toMatch(why);
      expect(api.newest().status).toBe("draft");
    },
  );
});

describe("send again", () => {
  /** Version 1's email failed, and words are typed on version 2. */
  const typedOverFailed = async () => {
    api.world.estimates = twoVersions({ status: "sent", emailFailedAt: FAILED_AT });
    const page = await openEstimate();
    await type(page, "note", "Words for version 2");
    return page;
  };

  it.each([
    ["failed", { emailFailedAt: FAILED_AT }, "The email didn't go out"],
    ["went to an old address", { emailChanged: true }, "The customer's email changed"],
  ])(
    "Given a sent estimate whose email %s, when the page shows, then a notice says what is wrong with Resend; pressed, `resendEstimate` is sent once and a line says it is emailed again",
    async (_, mark, line) => {
      const page = await openAs("sent", mark);
      const before = page.text();

      await page.press("Resend");

      expect(before).toContain(line);
      expect(api.writes()).toEqual([
        {
          id: "resendEstimate",
          input: {
            params: { estimateId: api.newest().id },
            body: { businessId: A },
            idempotencyKey: expect.any(String),
          },
        },
      ]);
      expect(page.text()).toContain(`Emailing it again to ${EMAIL}`);
      expect(page.text()).not.toContain(line);
      expect(isOff(page, "Resend")).toBeUndefined();
    },
  );

  // B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
  it('Given a waiting estimate, when its screen shows, then the line where a failure shows says "The email is waiting", with no Resend', async () => {
    const page = await openAs("sent", { emailWaitsUntil: "2026-12-23T00:01:00.000Z" });

    expect(page.text()).toContain("The email is waiting");
    expect(page.text()).not.toMatch(/email changed|didn't go out/);
    expect(isOff(page, "Resend")).toBeUndefined();
  });

  it("Given a sent estimate with no mark, when the page shows, then there is no Resend", async () => {
    const page = await openAs("sent");

    expect(page.words()).toContain("Sent");
    expect(isOff(page, "Resend")).toBeUndefined();
  });

  it("Given a version 2 draft over a version 1 whose email failed, when Resend is pressed, then version 1 is sent again and what is typed on version 2 stays", async () => {
    const page = await typedOverFailed();
    const [first] = api.world.estimates;

    await page.press("Resend");

    expect(api.writes().map(({ id, input }) => [id, input.params])).toEqual([
      ["resendEstimate", { estimateId: first?.id }],
    ]);
    expect(valuesOf(page, "note")).toEqual(["Words for version 2"]);
    expect(isOff(page, "Save draft")).toBe(false);
  });

  it("Given text typed on version 2 while another person saved it, when Resend of version 1 runs between two saves, then both saves write nothing and the page still says it changed", async () => {
    const page = await typedOverFailed();
    api.savedByAnother();

    await page.press("Save draft");
    await page.press("Resend");
    await page.press("Save draft");

    expect(api.writes().map(({ id }) => id)).toEqual(["resendEstimate"]);
    expect(api.newest().lines.map(({ text }) => text)).toEqual(["Their line"]);
    expect(page.text()).toContain("This estimate changed since you opened it");
    expect(valuesOf(page, "note")).toEqual(["Words for version 2"]);
  });

  it.each([
    [409, "estimate_approved", "The customer already approved a version of this estimate", true],
    [422, "no_customer_email", "no email", true],
    [429, "rate_limited", "Too many tries. Try again later.", false],
  ])(
    "Given a Resend refused with %s `%s`, then a line says why, the page reads again when something changed, and what is typed on version 2 stays",
    async (status, code, why, readsAgain) => {
      const page = await typedOverFailed();
      const [first, second] = api.world.estimates as [Estimate, Estimate];
      api.routes.resendEstimate = () => {
        if (code === "estimate_approved") {
          api.world.estimates = [{ ...first, status: "approved" }, second];
        }
        return refused(status, code);
      };
      const before = api.reads();

      await page.press("Resend");

      expect(page.text()).toContain(why);
      expect(api.reads() > before).toBe(readsAgain);
      expect(valuesOf(page, "note")).toEqual(["Words for version 2"]);
      expect(isOff(page, "Save draft")).toBe(false);
    },
  );

  it.each([
    ["a customer with no saved email", () => Object.assign(api.world, { email: null })],
    ["a done job", () => Object.assign(api.world, { jobStatus: "done" })],
    ["a canceled job", () => Object.assign(api.world, { jobStatus: "canceled" })],
  ])(
    "Given a sent estimate whose email failed and %s, when the page shows, then there is no Resend",
    async (_, given) => {
      given();

      const page = await openAs("sent", { emailFailedAt: FAILED_AT });

      expect(page.words()).toContain("Sent");
      expect(isOff(page, "Resend")).toBeUndefined();
    },
  );
});

describe("read only", () => {
  const expectNoAction = (page: Page) => {
    expect(hasFields(page)).toBe(false);
    for (const action of [...SENDS, "Add item", "Make a new version", "Resend"]) {
      expect([action, isOff(page, action)]).toEqual([action, undefined]);
    }
  };

  it.each(["done", "canceled"] as const)(
    "Given a %s job with a draft, when the page shows, then it is read only with no action",
    async (status) => {
      api.world.jobStatus = status;

      const page = await openAs("draft");

      expect(page.words()).toEqual(expect.arrayContaining(["Draft", "$469.81"]));
      expectNoAction(page);
    },
  );

  it("Given a version 2 draft over an approved version 1, when the page shows, then it shows version 1 and Approved with no action", async () => {
    api.world.estimates = twoVersions({ status: "approved" }, { taxBasisPoints: 0 });

    const page = await openEstimate();

    expect(page.words()).toEqual(expect.arrayContaining(["Version 1", "Approved", "$469.81"]));
    expect(page.words()).not.toContain("Draft");
    expectNoAction(page);
  });
});

describe("a new version", () => {
  it.each(["sent", "declined", "expired"] as const)(
    'Given a %s estimate, when Make a new version is pressed, then `reviseEstimate` is sent and the page shows the new draft with the same number and "Version 2"',
    async (status) => {
      const page = await openAs(status);
      const { id } = api.newest();

      await page.press("Make a new version");

      expect(api.writes()).toEqual([
        {
          id: "reviseEstimate",
          input: {
            params: { estimateId: id },
            body: { businessId: A },
            idempotencyKey: expect.any(String),
          },
        },
      ]);
      expect(page.text()).toContain("E-1007");
      expect(page.words()).toEqual(expect.arrayContaining(["Draft", "Version 2"]));
      expect(isOff(page, "Save draft")).toBe(true);
      expect(valuesOf(page, "note")).toEqual(["Old locks taken away."]);
    },
  );

  it("Given a version 2 draft whose version 1 is sent, when the page shows, then a line says version 1 still stands until this one is sent", async () => {
    api.world.estimates = twoVersions({ status: "sent" });

    const page = await openEstimate();

    expect(page.text()).toContain("Version 1 still stands until this one is sent");
  });
});

describe("decided by hand", () => {
  it.each(["draft", "sent", "expired"] as const)(
    "Given a %s estimate with items, when Mark approved is pressed, then the card asks with the total, says it becomes the job's price and tax, and can't be undone, and Confirm is off until a way is picked",
    async (status) => {
      const page = await openAs(status);
      await page.press("Mark approved");
      const before = isOff(page, "Confirm");
      const words = page.text();

      const after: unknown[] = [];
      for (const way of ["By phone", "In person", "By message"]) {
        await pickWay(page, way);
        after.push(isOff(page, "Confirm"));
      }

      expect(words).toContain("Mark E-1007 approved for $469.81?");
      expect(words).toContain("This becomes the job's price and tax, and can't be undone.");
      expect(before).toBe(true);
      expect(after).toEqual([false, false, false]);
      expect(api.writes()).toEqual([]);
    },
  );

  it.each([
    ["Mark approved", "approved", "By phone", "phone"],
    ["Mark declined", "declined", "In person", "in_person"],
  ])(
    "Given %s is confirmed, then `decideEstimateByHand` holds the decision, the way, and the `totalCents` and `updatedAt` that were shown, with one Idempotency-Key",
    async (button, decision, way, how) => {
      const page = await openAs("sent");
      const { id, totalCents, updatedAt } = api.newest();
      await page.press(button);
      await pickWay(page, way);

      await page.press("Confirm");

      expect(api.writes()).toEqual([
        {
          id: "decideEstimateByHand",
          input: {
            params: { estimateId: id },
            body: { businessId: A, decision, how, totalCents, updatedAt },
            idempotencyKey: expect.any(String),
          },
        },
      ]);
    },
  );

  it("Given an approval answers, then the page shows Approved with the day and how, no action, and Owner job, the job page and Jobs read their price again", async () => {
    const page = await openAs("sent");
    const client = seen.client as QueryClient;
    const priced = [["ownerJob", A, JOB, "detail"], ["jobWork", A, JOB, "ann"], ["jobsSearch"]];
    for (const key of priced) client.setQueryData(key, {});
    await page.press("Mark approved");
    await pickWay(page, "By phone");

    await page.press("Confirm");

    expect(page.words()).toContain("Approved");
    expect(page.text()).toContain("Dec 22, 2026, by phone");
    for (const action of [...SENDS, "Make a new version", "Resend", "Confirm"]) {
      expect([action, isOff(page, action)]).toEqual([action, undefined]);
    }
    // Not there any more counts too: it is read when that screen shows.
    expect(priced.map((key) => client.getQueryState(key)?.isInvalidated ?? true)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("Given Mark declined is confirmed, then the page shows Declined with the day and how, and offers Make a new version", async () => {
    const page = await openAs("sent");
    await page.press("Mark declined");
    await pickWay(page, "By message");

    await page.press("Confirm");

    expect(page.words()).toContain("Declined");
    expect(page.text()).toContain("Dec 22, 2026, by message");
    expect(isOff(page, "Make a new version")).toBe(false);
    expect(isOff(page, "Mark declined")).toBeUndefined();
  });

  it("Given a tech, when a sent estimate shows, then there is no way to mark an answer", async () => {
    seen.businesses = { [A]: TECH };

    const page = await openAs("sent");

    expect(isOff(page, "Make a new version")).toBe(false);
    expect(page.text()).not.toMatch(/Mark (approved|declined)/);
  });
});
