// Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job (B374), Money. The whole page with its
// hooks in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx, with the
// assumed markup). The saved money's numbers don't add up on purpose, so a sum made in the app fails.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/side-panel/web-job-done.png.
import type { CorrectionPreview, JobsTableRow } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  button,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  failed,
  footerButtons,
  inDialog,
  job,
  moneyPreview,
  named,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  searchBox,
  section,
  sections,
  sentTo,
  settle,
  setUp,
  sharePreview,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const title = () => words(dialog()?.querySelector("h2"));
const money = () => words(section("Money"));
/** A field of the correction form by the start of its label. */
const field = (label: string) =>
  [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((one) => words(one).startsWith(label))
    ?.querySelector<HTMLInputElement>("input, textarea") ?? null;
const dimmed = () => document.querySelector('[class*="bg-text-primary/40"]');
const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');

async function typeIn(label: string, text: string) {
  const input = field(label);
  if (!input) throw new Error(`No ${label} field`);
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // The split is asked after the typing stops.
  await wait(300);
  await settle();
}

/** A real press sends all of these; a click alone would not close anything. */
async function pressOutside(target: Element | null) {
  if (!target) throw new Error("No dimmed page");
  const init = { bubbles: true, cancelable: true, button: 0 };
  act(() => {
    target.dispatchEvent(new PointerEvent("pointerdown", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mousedown", init));
    target.dispatchEvent(new PointerEvent("pointerup", { ...init, pointerType: "mouse" }));
    target.dispatchEvent(new MouseEvent("mouseup", init));
    target.dispatchEvent(new MouseEvent("click", init));
  });
  await settle();
}

const sarah = (parts: Partial<JobsTableRow> = {}) =>
  doneJob({
    customerName: "Sarah Miller",
    jobType: { name: "Lockout", icon: "key" },
    techId: DANI,
    techName: "Dani",
    amountCents: 18_500,
    ...parts,
  });

async function openJob(row: JobsTableRow, preview: Partial<CorrectionPreview> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row]);
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview(preview) });
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName as string)));
  return row;
}

/** Opens Sarah's done job and its correction form. */
async function openForm() {
  const row = await openJob(sarah());
  await press(inDialog("Correct the amount"));
  return row;
}
const backTo = (row: JobsTableRow) =>
  [...(dialog()?.querySelectorAll<HTMLElement>("button, a") ?? [])].find((one) =>
    words(one).includes(`#${row.number}`),
  );

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.change_amount_after_close"] };
  api.answers.previewJobPercent = sharePreview;
  api.answers.getJobClosePhoto = () => ok({ photo: null });
  await open(<p />);
});
afterEach(tearDown);

describe("the job's panel: money", () => {
  it('Given an open job, then Money shows the quote (or the type\'s price range) and the tech share, "Set when the job is closed"', async () => {
    await openJob(job({ quotedPriceCents: 13_000 }));
    const quoted = money();
    const row = job({ quotedPriceCents: null });
    api.table = () => page([row]);
    api.answers.getJobDetail = detailsOf([row], {
      jobType: {
        ...row.jobType,
        priceMinCents: 9_500,
        priceMaxCents: 18_500,
        durationMinutes: 60,
      },
    });
    await openFresh(<JobsPage />);
    await press(openButton(rowOf("Omar Haddad")));

    const range = money();

    expect(quoted).toContain("Set when the job is closed");
    expect(quoted).toMatch(/Quote ?\$130(\.00)?(?!\d)/);
    expect(quoted).toMatch(/Tech share ?35%/);
    expect(range).toMatch(/\$95(\.00)? to \$185(\.00)?/);
  });

  it("Given Change on the tech share, then Save share is off until the pick changes, saves it, and Cancel sends nothing", async () => {
    api.answers.setJobPercent = () => ok({ percent: {} });
    const row = await openJob(job());

    await press(inDialog("Change"));
    const opened = { buttons: footerButtons(), off: inDialog("Save share")?.disabled };
    await press(inDialog("Cancel"));
    const canceled = { buttons: footerButtons(), sent: sentTo("setJobPercent").length };
    await press(inDialog("Change"));
    const custom = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
      words(one).startsWith("Custom for this job"),
    );
    await press(custom?.querySelector("input"));
    await press(button("Raise share"));
    await press(inDialog("Save share"));

    expect(title()).toBe("Omar Haddad");
    expect(opened).toEqual({ buttons: ["Cancel", "Save share"], off: true });
    expect(canceled).toEqual({ buttons: [], sent: 0 });
    expect(sentTo("setJobPercent").map(({ input }) => input)).toEqual([
      { params: { jobId: row.id }, body: { businessId: A, jobPercent: 36 } },
    ]);
  });

  it("Given Change on the tech share, then the picked choice has the focus, and Cancel or Save gives it back to Change", async () => {
    api.answers.setJobPercent = () => ok({ percent: {} });
    await openJob(job());
    const focus = () => document.activeElement;
    const choice = (name: string) =>
      [...(dialog()?.querySelectorAll("label") ?? [])]
        .find((one) => words(one).startsWith(name))
        ?.querySelector("input");

    await press(inDialog("Change"));
    const opened = { on: focus(), picked: choice("Business default") };
    await press(inDialog("Cancel"));
    const canceled = { on: focus(), change: inDialog("Change") };
    await press(inDialog("Change"));
    await press(choice("Custom for this job"));
    await press(button("Raise share"));
    await press(inDialog("Save share"));

    expect(opened.picked?.checked).toBe(true);
    expect(opened.on).toBe(opened.picked);
    expect(canceled.change).toBeDefined();
    expect(canceled.on).toBe(canceled.change);
    expect(sentTo("setJobPercent")).toHaveLength(1);
    expect(inDialog("Change")).toBeDefined();
    expect(focus()).toBe(inDialog("Change"));
  });

  it("Given a share save on its way, when the owner moves to the search box, then the answer leaves the focus there", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.setJobPercent = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    await openJob(job());
    await press(inDialog("Change"));
    const custom = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
      words(one).startsWith("Custom for this job"),
    );
    await press(custom?.querySelector("input"));
    await press(button("Raise share"));
    await press(inDialog("Save share"));
    act(() => searchBox()?.focus());

    answer(ok({ percent: {} }));
    await settle();

    expect(inDialog("Change")).toBeDefined();
    expect(document.activeElement).toBe(searchBox());
  });

  it('Given a done job whose tech has the money, then Money is the first section: amount, method, parts, share, "Dani keeps" and "Dani gives you", as the API sent them', async () => {
    await openJob(sarah());

    const text = money();

    expect(sections()[0]).toBe("Money");
    expect(text).toContain("$185.00");
    expect(text).toContain("Cash");
    expect(text).toMatch(/Parts ?\$12\.00/);
    expect(text).toMatch(/Tech share ?35%/);
    expect(text).toMatch(/Dani keeps ?\$72\.55/);
    expect(text).toMatch(/Dani gives you ?\$112\.46/);
  });

  it('Given a done job whose business has the money, then it shows "You give Dani" and "You keep" as the API sent them', async () => {
    await openJob(sarah({ paymentMethod: "card" }), { paidTo: "business" });

    const text = money();

    expect(text).toContain("Card");
    expect(text).toMatch(/You give Dani ?\$72\.55/);
    expect(text).toMatch(/You keep ?\$110\.47/);
    expect(text).not.toContain("gives you");
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given an owner's own done job, then no share and no line between them and the business shows", async () => {
    const all = {
      amountCents: 18_500,
      techShareCents: 0,
      businessShareCents: 18_500,
      businessKeepsCents: 18_500,
    };
    await openJob(sarah(), { paidTo: "business", techPercent: 0, partsCents: 0, now: all });

    const text = money();

    expect(text).toMatch(/You keep ?\$185\.00/);
    expect(text).not.toMatch(/Tech share|You give/);
  });

  it("Given no parts, then the Parts row is hidden; given a $0 job, then $0.00 shows", async () => {
    const none = {
      amountCents: 0,
      techShareCents: 0,
      businessShareCents: 0,
      businessKeepsCents: 0,
    };

    await openJob(sarah({ amountCents: 0 }), { partsCents: 0, now: none });

    expect(money()).toContain("$0.00");
    expect(money()).toMatch(/Dani keeps ?\$0\.00/);
    expect(money()).not.toContain("Parts");
  });

  it("Given Correct the amount, then the form opens in the same panel, dimmed, with a Back link to the job, and Back or Cancel sends nothing", async () => {
    const row = await openJob(sarah());
    const before = { form: field("New price"), dimmed: dimmed() };

    await press(inDialog("Correct the amount"));
    const form = {
      title: title(),
      amount: field("New price") !== null,
      dimmed: dimmed() !== null,
      modal: dialog()?.getAttribute("aria-modal"),
      footer: footerButtons(),
      back: words(backTo(row)),
    };
    const seen = [];
    for (const leave of [() => press(backTo(row)), () => press(inDialog("Cancel"))]) {
      await typeIn("New price", "150");
      await leave();
      seen.push({ title: title(), form: field("New price"), footer: footerButtons() });
      await press(inDialog("Correct the amount"));
    }

    expect(before).toEqual({ form: null, dimmed: null });
    expect(form).toEqual({
      title: "Correct the amount",
      amount: true,
      dimmed: true,
      modal: "true",
      footer: ["Cancel", "Save correction"],
      back: `Sarah Miller · ${`#${row.number}`}`,
    });
    const job = { title: "Sarah Miller", form: null, footer: ["Correct the amount"] };
    expect(seen).toEqual([job, job]);
    expect(sentTo("correctJobAmount")).toEqual([]);
  });

  it("Given typed text in that form, when the dimmed page is clicked, then the form and the text stay", async () => {
    await openForm();
    await typeIn("New price", "150");
    await typeIn("Reason", "Wrong price");

    await pressOutside(dimmed());

    expect(field("New price")?.value).toBe("150");
    expect(field("Reason")?.value).toBe("Wrong price");
  });

  it("Given a saved correction, then the panel shows the job with the new money", async () => {
    const row = await openForm();
    api.answers.correctJobAmount = () => {
      api.table = () => page([{ ...row, amountCents: 15_000 }]);
      api.answers.previewJobCorrection = () =>
        ok({
          preview: moneyPreview({
            now: {
              amountCents: 15_000,
              techShareCents: 6_030,
              businessShareCents: 8_971,
              businessKeepsCents: 8_772,
            },
          }),
        });
      return ok({});
    };
    await typeIn("New price", "150");
    await typeIn("Reason", "Wrong price");

    await press(inDialog("Save correction"));

    expect(sentTo("correctJobAmount").map(({ input }) => input.body)).toMatchObject([
      { businessId: A, amountCents: 15_000, reason: "Wrong price" },
    ]);
    expect(title()).toBe("Sarah Miller");
    expect(field("New price")).toBeNull();
    expect(money()).toContain("$150.00");
    expect(money()).toMatch(/Dani keeps ?\$60\.30/);
    expect(money()).toMatch(/Dani gives you ?\$89\.71/);
  });

  it('Given an amount below the parts, then "Parts cost more than the job" shows and Escape closes only that question', async () => {
    api.answers.correctJobAmount = () => failed("parts_above_amount_not_confirmed");
    await openForm();
    await typeIn("New price", "5");
    await typeIn("Reason", "Wrong price");

    await press(inDialog("Save correction"));
    const asked = words(question());
    act(() => {
      (question()?.contains(document.activeElement)
        ? document.activeElement
        : question()
      )?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    await settle();

    expect(asked).toContain("Parts cost more than the job");
    expect(question()).toBeNull();
    expect(title()).toBe("Correct the amount");
    expect(field("New price")?.value).toBe("5");
    expect(named(dialog() as Element, "Save correction")).toBeDefined();
    expect(sentTo("correctJobAmount")).toHaveLength(1);
  });
});
