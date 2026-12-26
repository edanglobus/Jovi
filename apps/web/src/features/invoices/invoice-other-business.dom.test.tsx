// Spec: agent-os/specs/2026-12-26-0800-other-business-notices (B708), "Ways out" and "Permissions": the
// Invoice page of a job in B, for a person whose pages show A. The page on a test router with the real
// AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  button,
  FULL_OWNER,
  invoice,
  invoiceUrl,
  last,
  open,
  press,
  sentTo,
  server,
  setUp,
  shown,
  signedIn,
  store,
  tearDown,
  type,
} from "../../../test/invoice-page.fake";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

const IN_B = `${invoiceUrl()}?business=${B}`;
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
  signedIn({ businesses: { [A]: FULL_OWNER, [B]: FULL_OWNER } });
});
afterEach(tearDown);

describe("the Invoice page of another business", () => {
  it("Given the Invoice page's address with B, then it reads and saves in B", async () => {
    store.invoices = [invoice({ status: "draft", businessId: B })];
    await open(InvoicePage, IN_B);
    const read = businessesAsked();
    await type("note", "Words for B");

    await press(button("Save draft"));

    expect(read).toEqual([B]);
    expect(sentTo("editInvoice").map((one) => one.body)).toMatchObject([
      { businessId: B, note: "Words for B" },
    ]);
    expect(businessesAsked()).toEqual([B]);
    expect(last().note).toBe("Words for B");
  });

  it("Given an Invoice address with a business where the person has no `job.close`, then the page says no access and asks for nothing", async () => {
    const noClose = FULL_OWNER.filter((one) => one !== "job.close");
    store.invoices = [invoice()];
    // Not allowed to close jobs in B, and no longer in B at all.
    const people: Record<string, string[]>[] = [
      { [A]: FULL_OWNER, [B]: noClose },
      { [A]: FULL_OWNER },
    ];
    for (const businesses of people) {
      signedIn({ businesses });
      server.sent = [];

      await open(InvoicePage, IN_B);

      expect(shown()).toMatch(/no access/i);
      expect(server.sent).toEqual([]);
    }
  });

  it("Given an Invoice address with a `business` that is no UUID, then the page says no access and asks for nothing", async () => {
    // The job is A's own: without the bad business this address would open it.
    store.invoices = [invoice()];

    await open(InvoicePage, `${invoiceUrl()}?business=nope`);

    expect(shown()).toMatch(/no access/i);
    expect(server.sent).toEqual([]);
  });
});
