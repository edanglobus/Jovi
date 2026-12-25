// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Card in the job drawer".
// The jobs page with its hooks in happy-dom. The card is a <section> headed "Estimate".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimate, FAILED_AT } from "../../../test/estimate-page.fake";
import {
  A,
  api,
  auth,
  button,
  canceledJob,
  detailsOf,
  dialog,
  doneJob,
  failed,
  job,
  never,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const PRICER = [...OWNER, "job.close"];
const card = () =>
  [...(dialog()?.querySelectorAll("section") ?? [])].find(
    (one) => words(one.querySelector("h2, h3")) === "Estimate",
  );
const linkIn = (name: string) =>
  [...(card()?.querySelectorAll("a") ?? [])].find((one) => words(one) === name);
const noEstimate = () => failed("not_found");

async function openDrawer(row = job()) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row]);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName as string)));
  return row;
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: PRICER };
  api.answers.getJobEstimate = noEstimate;
  await open(<p />);
});
afterEach(tearDown);

describe("the Estimate card in the job drawer", () => {
  it('Given an open job with no estimate, when its drawer opens, then the Estimate card shows "Create estimate" linking to /jobs/<id>/estimate', async () => {
    const row = await openDrawer();

    const link = linkIn("Create estimate");

    expect(link?.getAttribute("href")).toBe(`/jobs/${row.id}/estimate`);
    expect(sentTo("getJobEstimate")[0]?.input).toMatchObject({
      params: { jobId: row.id },
      query: { businessId: A },
    });
  });

  it("Given an open job with a draft, sent, approved, declined or expired estimate, when its drawer opens, then the card shows its number (E-1007), that status and the API's total, with Edit estimate for a draft and View estimate for the rest", async () => {
    const statuses = [
      ["draft", "Draft", "Edit estimate"],
      ["sent", "Sent", "View estimate"],
      ["approved", "Approved", "View estimate"],
      ["declined", "Declined", "View estimate"],
      ["expired", "Expired", "View estimate"],
    ] as const;

    for (const [status, word, action] of statuses) {
      api.answers.getJobEstimate = () => ok({ estimate: estimate({ status }) });

      const row = await openDrawer();

      expect(words(card())).toContain("E-1007");
      expect(words(card())).toContain(word);
      expect(words(card())).toContain("$469.81");
      expect(linkIn(action)?.getAttribute("href")).toBe(`/jobs/${row.id}/estimate`);
    }
  });

  it("Given a done or canceled job with no estimate, when its drawer opens, then there is no Estimate card", async () => {
    for (const closed of [doneJob(), canceledJob()]) {
      await openDrawer(closed);

      expect(dialog()).not.toBeNull();
      expect(card()).toBeUndefined();
    }
    // The control: the same drawer of an open job has the card.
    await openDrawer();
    expect(card()).toBeDefined();
  });

  it("Given a done or canceled job with a draft, when its drawer opens, then the card shows it with View estimate, not Edit estimate", async () => {
    api.answers.getJobEstimate = () => ok({ estimate: estimate() });
    for (const closed of [doneJob(), canceledJob()]) {
      await openDrawer(closed);

      expect(words(card())).toContain("Draft");
      expect(linkIn("View estimate")?.getAttribute("href")).toBe(`/jobs/${closed.id}/estimate`);
      expect(linkIn("Edit estimate")).toBeUndefined();
    }
  });

  it("Given the estimate read fails with anything but 404, when the drawer shows, then only the card says it couldn't load, with Try again; the rest of the drawer works", async () => {
    api.answers.getJobEstimate = () => failed("internal_error");
    // The Money card reads by itself too: it must not be the one that fails here.
    api.answers.previewJobPercent = never;
    await openDrawer();
    expect(words(card())).toMatch(/couldn.t load/i);
    expect(shown().match(/couldn.t load/gi)).toHaveLength(1);
    expect(words(dialog())).toContain("Dani Reyes");
    api.answers.getJobEstimate = () => ok({ estimate: estimate() });

    await press(
      [...(card()?.querySelectorAll("button") ?? [])].find((one) => words(one) === "Try again"),
    );

    expect(words(card())).toContain("E-1007");
    await press(button("Close"));
    expect(dialog()).toBeNull();
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it.each([
    ["failed", { emailFailedAt: FAILED_AT }, /email didn.t go out/i],
    ["changed", { emailChanged: true }, /customer.s email changed/i],
    // B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
    ["waits", { emailWaitsUntil: "2026-12-23T00:01:00.000Z" }, /the email is waiting/i],
  ])(
    "Given each mark on the web's drawer card (%s), also on the version before a draft, when it shows, then it says which",
    async (_name, mark, says) => {
      const first = estimate({ status: "sent" });
      const draft = estimate({ version: 2, previousVersionId: first.id });
      const cards: boolean[] = [];

      for (const [newest, previous] of [
        [first, first],
        [{ ...first, ...mark }, first],
        [draft, first],
        [draft, { ...first, ...mark }],
      ]) {
        api.answers.getJobEstimate = () => ok({ estimate: newest });
        api.answers.getEstimate = () => ok({ estimate: previous });
        await openDrawer();
        expect(words(card())).toContain("E-1007");
        cards.push(says.test(words(card())));
      }

      expect(cards).toEqual([false, true, false, true]);
    },
  );
});
