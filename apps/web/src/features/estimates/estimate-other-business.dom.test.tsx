// Spec: agent-os/specs/2026-12-26-0800-other-business-notices (B708), "Ways out" and "Permissions": the
// Estimate page of a job in B, for a person whose pages show A. The page on a test router with the real
// AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  address,
  B,
  button,
  check,
  estimate,
  estimateUrl,
  inCheck,
  JOB,
  NOW,
  newest,
  OWNER,
  ok,
  open,
  press,
  sentTo,
  server,
  setUp,
  shown,
  signedIn,
  tearDown,
  type,
  values,
} from "../../../test/estimate-page.fake";
import { NotificationsBell } from "../notifications";
import { LinkProvider, RouterLink } from "../ui";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

const IN_B = `${estimateUrl()}?business=${B}`;
/** Another job, in B. */
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
/** The businesses named by every call that names one. */
const businessesAsked = () => [
  ...new Set(
    server.sent
      .map(({ input: { params, query, body } }) => [params, query, body])
      .flatMap((parts) => parts.map((part) => part?.businessId))
      .filter((id) => id !== undefined),
  ),
];

beforeEach(() => {
  setUp();
  signedIn({ businesses: { [A]: OWNER, [B]: OWNER } });
});
afterEach(tearDown);

describe("the Estimate page of another business", () => {
  it("Given the Estimate page's address with B, then it reads and saves in B", async () => {
    server.estimates = [estimate({ businessId: B })];
    await open(EstimatePage, IN_B);
    const read = businessesAsked();
    await type("note", "Words for B");

    await press(button("Save draft"));

    expect(read).toEqual([B]);
    expect(sentTo("editEstimate").map((one) => one.body)).toMatchObject([
      { businessId: B, note: "Words for B" },
    ]);
    expect(businessesAsked()).toEqual([B]);
    expect(newest().note).toBe("Words for B");
  });

  it("Given an Estimate address with a business where the person has no `job.close`, then the page says no access and asks for nothing", async () => {
    const noClose = OWNER.filter((one) => one !== "job.close");
    // Not allowed to close jobs in B, and no longer in B at all.
    const people: Record<string, string[]>[] = [{ [A]: OWNER, [B]: noClose }, { [A]: OWNER }];
    for (const businesses of people) {
      signedIn({ businesses });
      server.sent = [];

      await open(EstimatePage, IN_B);

      expect(shown()).toMatch(/no access/i);
      expect(server.sent).toEqual([]);
    }
  });

  it("Given an Estimate address with a `business` that is no UUID, then the page says no access and asks for nothing", async () => {
    // The job is A's own: without the bad business this address would open it.
    server.estimates = [estimate()];

    await open(EstimatePage, `${estimateUrl()}?business=nope`);

    expect(shown()).toMatch(/no access/i);
    expect(server.sent).toEqual([]);
  });

  it("Given unsaved text on an Estimate page, when B's row is pressed, then the page asks first, and Stay keeps the text", async () => {
    const jobInB = `/jobs?job=${OTHER_JOB}&business=${B}`;
    const notice = {
      id: "0193b6a0-7c00-7000-8000-0000000000f1",
      businessId: B,
      category: "job_closed",
      jobId: OTHER_JOB,
      createdAt: NOW,
      readAt: null,
      businessName: "Bell Locks",
      jobTitle: "Rekey",
      jobNumber: null,
      amountCents: null,
      exportId: null,
      addedJob: null,
    };
    server.answers.listNotifications = () => ok({ items: [notice], nextCursor: null });
    server.answers.readNotification = () => ok({ notification: {} });
    server.estimates = [estimate()];
    // The shell's bell over the page, on the app's own link.
    await open(() => (
      <LinkProvider value={RouterLink}>
        <NotificationsBell />
        <EstimatePage />
      </LinkProvider>
    ));
    await type("note", "My words");
    await press(button("Notifications"));
    const link = document.querySelector<HTMLElement>('[aria-label="Notifications"] li a');
    expect(link?.getAttribute("href")).toBe(jobInB);

    await press(link);

    expect(check()).not.toBeNull();
    expect(address()).toBe(estimateUrl(JOB));
    await press(inCheck("Keep editing"));
    expect(address()).toBe(estimateUrl(JOB));
    expect(values("note")).toEqual(["My words"]);
  });
});
