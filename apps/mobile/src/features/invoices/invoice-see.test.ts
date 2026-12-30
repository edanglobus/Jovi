// Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563): "The card on a job", "See", "PDF and Resend" and
// "Permissions". The real page over the fake API of fake-invoices.ts.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, leave, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  EMAIL,
  fakeApi,
  files,
  invoice,
  isOff,
  JOB,
  jobOf,
  NOW,
  OWNER,
  offline,
  openCard,
  openInvoice,
  PDF_LINK,
  pressTogether,
  readAgain,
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

const ERASED = { sentTo: null, billTo: null };
const FAILED_AT = "2026-12-22T19:30:00.000Z";
const WAITS_UNTIL = "2026-12-23T06:00:00.000Z";
const ACTIONS = ["Download PDF", "Resend email", "Make a new version", "Undo paid", "Mark as paid"];
const offered = (page: Awaited<ReturnType<typeof openInvoice>>) =>
  ACTIONS.filter((label) => page.canPress(label));

describe("the card on a job", () => {
  it.each(["arrived", "done"] as const)(
    'Given an %s job with no invoice, then the Invoice card says "Create invoice" and opens the invoice page; nothing is made',
    async (status) => {
      const card = await openCard(jobOf({ status }));

      // The button says it all: no title over it.
      expect(card.words()).toEqual(["Create invoice"]);
      await card.press("Create invoice");

      expect(seen.router.push).toHaveBeenCalledWith({
        pathname: "/invoice/[jobId]",
        params: { jobId: JOB, businessId: A },
      });
      expect(api.writes()).toEqual([]);
    },
  );

  it.each([
    ["draft", "Draft"],
    ["sent", "Unpaid"],
    ["paid", "Paid"],
  ] as const)(
    "Given a %s invoice, when the card shows, then it says Invoice 1042, %s and the API's total",
    async (status, word) => {
      api.world.invoices = [invoice({ status })];

      const card = await openCard();

      expect(card.words()).toEqual(expect.arrayContaining(["Invoice 1042", word, "$469.81"]));
    },
  );

  it("Given an invoice whose email failed or waits, or a draft whose version before it has that, then the card says so", async () => {
    const said: string[] = [];
    for (const parts of [{ emailFailedAt: FAILED_AT }, { emailWaitsUntil: WAITS_UNTIL }]) {
      for (const invoices of [[invoice(parts)], twoVersions(parts)]) {
        api.world.invoices = invoices;
        said.push(String((await openCard()).rows()[0]?.line));
        await leave();
      }
    }
    expect(said).toEqual([
      "The email didn't go out",
      "The email didn't go out",
      "The email is waiting",
      "The email is waiting",
    ]);
  });

  it("Given an erased customer or a canceled job and no invoice, or a person without `job.close`, or a 403, then there is no card", async () => {
    const erased = await openCard(jobOf({ customer: null }));
    const canceled = await openCard(jobOf({ status: "canceled" }));
    await leave();
    api.breaks("getJobInvoice", () => bad("permission_denied", 403));
    const denied = await openCard();
    const reads = api.calls.length;
    seen.businesses = { [A]: ["job.view_all"] };
    const other = await openCard();

    expect([erased, canceled, denied, other].map((card) => card.words())).toEqual([[], [], [], []]);
    expect(api.calls).toHaveLength(reads);
  });

  it("Given the invoice can't be read, then only the card says so, and a press reads it again", async () => {
    api.world.invoices = [invoice()];
    const works = api.breaks("getJobInvoice");
    const card = await openCard();
    const failed = card.words();
    works();

    await card.press("Couldn't load the invoice");

    expect(failed).toContain("Couldn't load the invoice");
    expect(card.words()).toContain("Invoice 1042");
  });
});

describe("see an invoice", () => {
  it("Given a sent invoice, then it shows the number, Unpaid, the total, the day and address it was sent to, the items, subtotal, tax and total", async () => {
    api.world.invoices = [invoice()];

    const page = await openInvoice();

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "#1042",
        "Invoice 1042",
        "Unpaid",
        `Sent Dec 22, 2026 to ${EMAIL} · due on receipt`,
        "Rekey cylinder",
        "2 × $45.00",
        "$90.00",
      ]),
    );
    expect(page.reads("Subtotal", "$434.00")).toBe(true);
    expect(page.reads("Tax 8.25%", "$35.81")).toBe(true);
    expect(page.reads("Total", "$469.81")).toBe(true);
    expect(page.parts("HeadCard")[0]?.amount).toBe("$469.81");
    expect(offered(page)).toEqual([
      "Download PDF",
      "Resend email",
      "Make a new version",
      "Mark as paid",
    ]);
  });

  it("Given a paid invoice, then it shows Paid, the day and how it was paid", async () => {
    api.world.invoices = [invoice({ status: "paid" })];

    const page = await openInvoice();

    expect(page.words()).toContain("Paid");
    expect(page.text()).toContain("Paid Dec 22, 2026 · Cash");
    expect(page.text()).not.toContain("due on receipt");
    expect(offered(page)).toEqual(["Download PDF", "Resend email", "Undo paid"]);
  });

  it("Given a tax of 0, then there is no tax line on a sent invoice", async () => {
    api.world.invoices = [invoice({ taxBasisPoints: 0 })];

    expect((await openInvoice()).text()).not.toMatch(/Tax/);
  });

  it("Given version 2, when See version 1 is pressed, then version 1 shows as Replaced with only Download PDF; See version 2 goes back", async () => {
    const one = invoice({ status: "replaced" });
    api.world.invoices = [one, invoice({ version: 2, previousVersionId: one.id })];
    const page = await openInvoice();

    await page.press("See version 1");
    const first = [page.words().includes("Replaced"), offered(page)];
    await page.press("See version 2");

    expect(first).toEqual([true, ["Download PDF"]]);
    expect(page.words()).toContain("Unpaid");
  });

  it("Given a draft version 2 over a sent version 1, then a line says version 1 still stands until this one is sent", async () => {
    api.world.invoices = twoVersions();

    const page = await openInvoice();

    expect(page.words()).toContain("Version 1 still stands until this one is sent");
    expect(page.words()).toContain("Draft");
  });

  it.each([
    ["sent", "Mark as paid"],
    ["paid", "Undo paid"],
  ] as const)(
    "Given a %s invoice of an erased customer, then the page says so and offers only %s",
    async (status, action) => {
      api.world.invoices = [invoice({ status, ...ERASED })];

      const page = await openInvoice();

      expect(page.text()).toContain("This customer's details were erased");
      expect(offered(page)).toEqual([action]);
    },
  );
});

describe("PDF and Resend", () => {
  it("Given a sent invoice, when Download PDF is pressed, then a new link is asked, the file opens in the share sheet, and the link is in no query, route or log", async () => {
    const logs = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    api.world.invoices = [invoice()];
    const page = await openInvoice();

    await page.press("Download PDF");
    await page.press("Download PDF");

    expect(files.downloads).toEqual([
      [PDF_LINK, "Invoice 1042.pdf"],
      [PDF_LINK, "Invoice 1042.pdf"],
    ]);
    expect(files.shared[0]).toEqual(["file://cache/Invoice 1042.pdf", "application/pdf"]);
    expect(api.sentTo("getInvoicePdf")).toHaveLength(2);
    const cache = (seen.client as QueryClient).getQueryCache().getAll();
    const out = [
      cache.map(({ state, queryKey }) => [state.data, queryKey]),
      seen.router.push.mock.calls,
      logs.map((spy) => spy.mock.calls),
    ];
    expect(JSON.stringify(out)).not.toContain("secret");
  });

  it("Given `pdf_not_ready`, `storage_unavailable` or a failed download, then a line says to try again in a moment", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();
    const said: boolean[] = [];
    for (const [code, status] of [
      ["pdf_not_ready", 409],
      ["storage_unavailable", 503],
    ] as const) {
      const works = api.breaks("getInvoicePdf", () => bad(code, status));
      await page.press("Download PDF");
      said.push(page.words().includes("Couldn't get the PDF. Try again in a moment."));
      works();
    }
    files.fails = true;
    await page.press("Download PDF");
    said.push(page.words().includes("Couldn't get the PDF. Try again in a moment."));

    expect(said).toEqual([true, true, true]);
    expect(files.shared).toEqual([]);
  });

  it("Given the page was left while the file was on its way, then no share sheet opens", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();
    const pressed = page.press("Download PDF");
    await leave();
    await pressed;
    await settle();

    expect(files.shared).toEqual([]);
  });

  it("Given a sent or paid invoice, when Resend email is pressed, then `resendInvoice` is sent once with a key and a line says the address; with the email still waiting it says that", async () => {
    api.world.invoices = [invoice({ status: "paid" })];
    const page = await openInvoice();
    await page.press("Resend email");
    const sent = page.words();
    await leave();
    api.world.invoices = [invoice({ emailWaitsUntil: WAITS_UNTIL })];
    const waiting = await openInvoice();

    await waiting.press("Resend email");

    expect(sent).toContain(`Emailing it again to ${EMAIL}`);
    expect(waiting.words()).toContain("The email is already waiting");
    expect(new Set(api.keysOf("resendInvoice")).size).toBe(2);
  });

  it("Given Resend email is pressed twice at once, then one `resendInvoice` goes", async () => {
    api.world.invoices = [invoice()];
    const page = await openInvoice();

    await pressTogether(page, "Resend email");

    expect(api.writes()).toEqual(["resendInvoice"]);
  });

  it("Given an invoice whose email failed, then a notice says so; given `wentOutPaid`, then a line says its PDF still says paid, and there is Make a new version and no Resend", async () => {
    api.world.invoices = [invoice({ emailFailedAt: FAILED_AT, wentOutPaid: true })];

    const page = await openInvoice();

    expect(page.words()).toEqual(
      expect.arrayContaining(["The email didn't go out", "Its PDF still says paid"]),
    );
    expect(offered(page)).toEqual(["Download PDF", "Make a new version", "Mark as paid"]);
  });

  it("Given 429 on a resend, then a line says too many tries", async () => {
    api.world.invoices = [invoice()];
    api.breaks("resendInvoice", () => bad("rate_limited", 429));
    const page = await openInvoice();

    await page.press("Resend email");

    expect(page.words()).toContain("Too many tries. Try again later.");
  });
});

describe("offline and permissions", () => {
  it("Given no network, when the page opens, then it shows the offline state with Try again", async () => {
    api.world.invoices = [invoice()];
    const works = api.breaks("getJobInvoice", offline);
    const page = await openInvoice();
    const before = page.words();
    works();

    await page.press("Try again");

    expect(before).toEqual(
      expect.arrayContaining(["You're offline", "Connect to see this invoice."]),
    );
    expect(page.words()).toContain("Invoice 1042");
  });

  it.each(["job.close", "job.view_all"])(
    "Given a person without `%s`, when they open the link, then nothing is asked for and the page says no access",
    async (missing) => {
      seen.businesses = { [A]: OWNER.filter((key) => key !== missing) };

      const page = await openInvoice();

      expect(page.words()).toContain("No access to this page");
      expect(api.calls).toEqual([]);
    },
  );

  it("Given a person without `customer.view`, then no email is asked for, and they can make and send the invoice", async () => {
    seen.businesses = { [A]: OWNER.filter((key) => key !== "customer.view") };
    api.world.job = jobOf({ customer: null });
    const page = await openInvoice();

    await page.press("Create invoice");
    const words = page.text();
    await page.press("Send by email");
    await page.press("Confirm");

    expect(api.sentTo("getCustomer")).toEqual([]);
    expect(words).not.toContain("This customer has no email");
    expect(words).not.toContain(EMAIL);
    expect(api.writes()).toEqual(["createInvoice", "sendInvoice"]);
  });

  it.each([
    ["getJobInvoice", "permission_denied", 403],
    ["getJobDetail", "not_found", 404],
  ])(
    "Given `%s` answers `%s` after the page showed an invoice, then no name, item or note shows",
    async (route, code, status) => {
      api.world.invoices = [invoice()];
      const page = await openInvoice();
      api.breaks(route, () => bad(code, status));

      await readAgain();

      expect(page.words()).toContain("This job isn't available");
      expect(page.text()).not.toMatch(/Sarah|Rekey|Thank you|469/);
    },
  );

  it("Given another person signs in on the phone, then nothing of the first one shows", async () => {
    api.world.invoices = [invoice({ status: "draft" })];
    const page = await openInvoice();
    await page.type("Note to customer", "My words");
    for (const id of ["getJobInvoice", "getJobDetail"]) {
      api.breaks(id, () => bad("not_found", 404));
    }

    seen.userId = "0193b6a0-7c00-7000-8000-0000000000a8";
    await settle();

    expect(page.text()).not.toMatch(/Sarah|Rekey|My words|469/);
    expect(isOff(page, "Save draft")).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-26-1400-cancel-invoice (B591), "Phone".
describe("a canceled invoice", () => {
  it("Given a canceled invoice, when the invoice page or the job's card opens on the phone, then it says Canceled, not Replaced, and offers the PDF only", async () => {
    const canceledAt = "2026-12-22T19:00:00.000Z";
    api.world.invoices = [invoice({ status: "replaced", canceledAt, canceledInvoices: [] })];

    const page = await openInvoice();
    const onPage = [page.words(), offered(page)] as const;
    await leave();
    const card = (await openCard()).words();

    expect(onPage[0]).toContain("Canceled");
    expect(onPage[0]).not.toContain("Replaced");
    expect(onPage[1]).toEqual(["Download PDF"]);
    expect(card).toEqual(expect.arrayContaining(["Invoice 1042", "Canceled"]));
    expect(card).not.toContain("Replaced");
  });
});
