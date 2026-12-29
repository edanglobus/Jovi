// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563): "Create" and "Edit".
// The real page over the fake API of fake-invoices.ts.
import type { Invoice } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, good, held, leave, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  check,
  EMAIL,
  fakeApi,
  goBack,
  invoice,
  isOff,
  JOB,
  NOW,
  OWNER,
  offline,
  openInvoice,
  pressTogether,
  readAgain,
  timesLeft,
  twoVersions,
} from "./fake-invoices";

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
vi.mock("expo-crypto", async () => (await import("./fake-invoices")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  shareDeviceNow: (await import("./fake-invoices")).shareDeviceNow,
}));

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

const NOTE = "Note to customer";
const CHANGED = "This invoice changed since you opened it";
const draft = async () => {
  api.world.invoices = [invoice({ status: "draft" })];
  return openInvoice();
};

describe("create", () => {
  it("Given a job with no invoice, when the page opens, then it says what the invoice starts with and sends no create; Create invoice sends the business alone once, and the draft's form shows", async () => {
    const page = await openInvoice();
    const before = [page.text(), api.writes()];

    await page.press("Create invoice");

    expect(before[0]).toContain("It starts with the approved estimate");
    expect(before[1]).toEqual([]);
    expect(api.sentTo("createInvoice")).toEqual([
      { params: { jobId: JOB }, body: { businessId: A }, idempotencyKey: expect.any(String) },
    ]);
    expect(page.words()).toContain("Draft");
    expect(page.text()).toContain(`Sarah Miller · ${EMAIL}`);
    expect(page.field(NOTE)?.value).toBe("");
  });

  it("Given `invoice_exists`, then the one there shows, with a line that says so", async () => {
    const page = await openInvoice();
    api.world.invoices = [invoice()];

    await page.press("Create invoice");

    expect(page.words()).toEqual(
      expect.arrayContaining(["Unpaid", "This job already had an invoice. This is it."]),
    );
  });

  it("Given `job_canceled`, then the page says why there is none to make", async () => {
    const page = await openInvoice();
    api.world.job = { ...api.world.job, status: "canceled" };
    api.breaks("createInvoice", () => bad("job_canceled", 409));

    await page.press("Create invoice");

    expect(page.text()).toContain("No invoice was made: this job was canceled meanwhile");
    expect(page.text()).toContain("The job is canceled, so there is nothing to bill.");
    expect(page.canPress("Create invoice")).toBe(false);
  });

  it("Given a create that failed, when Try again is pressed, then the same key goes", async () => {
    const page = await openInvoice();
    const works = api.breaks("createInvoice", offline);
    await page.press("Create invoice");
    const failed = page.words();
    works();

    await page.press("Try again");

    const [first, again] = api.keysOf("createInvoice");
    expect(failed).toContain("No internet. Try again when you're back online");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(page.words()).toContain("Draft");
  });

  it("Given Create invoice is pressed twice at once, then one create goes", async () => {
    const page = await openInvoice();

    await pressTogether(page, "Create invoice");

    expect(api.writes()).toEqual(["createInvoice"]);
  });
});

describe("edit", () => {
  it("Given a draft, when an item, tax or the note changes and Save draft is pressed, then `editInvoice` holds all of it and the `updatedAt` seen, and the page shows the answer's totals", async () => {
    const page = await draft();
    const { id, updatedAt } = api.world.invoices[0] ?? {};
    await page.press("Rekey cylinder");
    await page.type("Price", "50");
    await page.press("Done");
    await page.press("Add item");
    await page.type("Tax", "0");
    await page.type(NOTE, "New note");

    await page.press("Save draft");

    expect(api.sentTo("editInvoice")).toEqual([
      {
        params: { invoiceId: id },
        body: {
          businessId: A,
          lines: [
            { text: "Rekey cylinder", quantity: 2, unitCents: 5000 },
            { text: "Smart lock", quantity: 1, unitCents: 24_900 },
            { text: "Install labor", quantity: 1, unitCents: 9500 },
          ],
          taxBasisPoints: 0,
          note: "New note",
          updatedAt,
        },
      },
    ]);
    expect(page.reads("Total", "$444.00")).toBe(true);
    expect(isOff(page, "Save draft")).toBe(true);
  });

  it('Given a changed price not saved yet, then the amounts read "—" with "Save to see the new total"; a changed note alone changes none', async () => {
    const page = await draft();
    await page.type(NOTE, "New note");
    const afterNote = page.reads("Total", "$469.81");
    await page.press("Rekey cylinder");

    await page.type("Price", "50");

    expect(afterNote).toBe(true);
    expect(page.reads("Total", "—")).toBe(true);
    expect(page.words()).toContain("Save to see the new total");
    expect(page.text()).not.toMatch(/469\.81|434\.00/);
  });

  it("Given a field with a problem, when Save draft is pressed, then nothing is sent, its item opens and the field says what is wrong", async () => {
    const page = await draft();
    await page.press("Rekey cylinder");
    await page.type("Price", "abc");
    await page.press("Done");

    await page.press("Save draft");

    expect(api.writes()).toEqual([]);
    expect(page.field("Price")?.error).toBe("Like 45 or 45.50");
    expect(page.words()).toContain("Nothing was saved. Fix what is marked in red.");
  });

  it("Given another person saved the draft, when it is saved, then the typed text stays under a notice until Show the saved one", async () => {
    const page = await draft();
    await page.type(NOTE, "My words");
    api.savedByAnother();

    await page.press("Save draft");
    const kept = [page.field(NOTE)?.value, page.words().includes(CHANGED)];
    await page.press("Show the saved one");

    expect(kept).toEqual(["My words", true]);
    expect(page.field(NOTE)?.value).toBe("Theirs");
    expect(page.words()).toContain("Their line");
    expect(page.words()).not.toContain(CHANGED);
    expect(api.world.invoices[0]?.note).toBe("Theirs");
  });

  it("Given a save that landed but whose answer got lost, when it is saved again, then it counts as saved", async () => {
    const page = await draft();
    await page.type("Tax", "0");
    api.losesAnswerOf("editInvoice");
    await page.press("Save draft");

    await page.press("Try again");

    expect(page.reads("Total", "$434.00")).toBe(true);
    expect(page.words()).not.toContain(CHANGED);
    expect(isOff(page, "Save draft")).toBe(true);
  });

  it("Given a save that failed, when the old text is put back and Try again is pressed, then nothing is sent", async () => {
    const page = await draft();
    await page.type(NOTE, "First");
    const works = api.breaks("editInvoice");
    await page.press("Save draft");
    works();
    await page.type(NOTE, "Thank you.");
    const before = api.writes();

    await page.press("Try again");

    expect(api.writes()).toEqual(before);
    expect(api.world.invoices[0]?.note).toBe("Thank you.");
    expect(page.field(NOTE)?.value).toBe("Thank you.");
    expect(page.canPress("Try again")).toBe(false);
  });

  it("Given a save that failed, when other text is typed and Try again is pressed, then the text on the page is saved", async () => {
    const page = await draft();
    await page.type(NOTE, "First");
    const works = api.breaks("editInvoice");
    await page.press("Save draft");
    works();
    await page.type(NOTE, "Second");

    await page.press("Try again");

    expect(api.world.invoices[0]?.note).toBe("Second");
    expect(page.field(NOTE)?.value).toBe("Second");
    expect(isOff(page, "Save draft")).toBe(true);
  });

  it("Given a read asked before a save and answered after it, then the saved draft still shows", async () => {
    const page = await draft();
    const old = api.world.invoices[0];
    const real = api.routes.getJobInvoice as (input: object) => unknown;
    const { route, answer } = held();
    api.routes.getJobInvoice = route;
    await readAgain();
    api.routes.getJobInvoice = real;
    await page.type(NOTE, "New note");
    await page.press("Save draft");

    answer(good({ invoice: old }));
    await settle();

    expect(page.field(NOTE)?.value).toBe("New note");
  });

  it("Given typed text on version 2, when version 1 can't be found, then a line says so and the text stays", async () => {
    api.world.invoices = twoVersions();
    api.breaks("getInvoice", () => bad("not_found", 404));
    const page = await openInvoice();
    await page.type(NOTE, "My words");

    await page.press("See version 1");

    expect(page.words()).toContain(
      "That can't be done any more. This is the invoice as it is now.",
    );
    expect(page.field(NOTE)?.value).toBe("My words");
    expect(isOff(page, "Save draft")).toBe(false);
  });

  it("Given `total_too_large`, then a line says the total is too high and the typed text stays", async () => {
    const page = await draft();
    await page.type(NOTE, "My words");
    api.breaks("editInvoice", () => bad("total_too_large", 422));

    await page.press("Save draft");

    expect(page.words()).toContain("The total is too high. Lower a price or a quantity.");
    expect(page.field(NOTE)?.value).toBe("My words");
  });

  it("Given text typed while a save is on its way, then it stays and can be saved after", async () => {
    const page = await draft();
    await page.type(NOTE, "First");
    const real = api.routes.editInvoice as (input: object) => unknown;
    const { route, answer } = held();
    api.routes.editInvoice = async (input) => {
      await route();
      return real(input);
    };
    await page.press("Save draft");
    await page.type(NOTE, "Second");

    answer(null);
    await settle();
    const kept = [page.field(NOTE)?.value, isOff(page, "Save draft")];
    await page.press("Save draft");

    expect(kept).toEqual(["Second", false]);
    expect(api.world.invoices[0]?.note).toBe("Second");
    expect(page.words()).not.toContain(CHANGED);
  });

  it("Given a sent invoice, when Make a new version is pressed, then the form of version 2 shows with the same number", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();

    await page.press("Make a new version");

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Invoice 1042",
        "Draft",
        "Version 2 is a draft. Check it, then send it.",
      ]),
    );
    expect(page.text()).toContain("Version 2\n");
    expect(page.field(NOTE)?.value).toBe("Thank you.");
    expect(api.sentTo("reviseInvoice")).toHaveLength(1);
  });

  it("Given typed text on version 2, when version 1 is marked paid elsewhere and the page reads again, then version 2 is read only and leaving asks nothing", async () => {
    api.world.invoices = twoVersions();
    const page = await openInvoice();
    await page.type(NOTE, "My words");
    const [one, two] = api.world.invoices as [Invoice, Invoice];
    api.world.invoices = [{ ...one, status: "paid", paidAt: NOW, paymentMethod: "cash" }, two];

    await readAgain();
    await goBack();

    expect(page.field(NOTE)).toBeUndefined();
    expect(page.canPress("Save draft")).toBe(false);
    expect(check(page)).toBeUndefined();
    expect(timesLeft()).toBe(1);
  });
});
