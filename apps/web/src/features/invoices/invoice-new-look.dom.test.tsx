// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959, design picture 40): an invoice draft in the new look.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  check,
  DESIGN_LINES,
  goOffline,
  host,
  invoice,
  ok,
  openOver,
  openWith,
  press,
  sentTo,
  server,
  setUp,
  shown,
  TOTAL,
  tearDown,
  type,
  values,
  wait,
  words,
} from "../../../test/invoice-page.fake";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: "on" }) }));

beforeEach(setUp);
afterEach(tearDown);

const draft = () =>
  openWith(
    InvoicePage,
    invoice({ status: "draft", billTo: { name: "Sarah Miller", address: "12 Oak St" } }),
  );
const bar = () => words(host.querySelector(".priced-bar"));

describe("an invoice draft in the new look", () => {
  it("Given a draft, then the customer is the title, the amounts count while typing, and it saves itself as typed", async () => {
    await draft();
    expect(words(host.querySelector("h1"))).toBe("Invoice for Sarah Miller");
    expect(shown()).toContain(TOTAL);
    const [first] = DESIGN_LINES;
    await type("price", "50", 0);
    expect(shown()).toContain(`$${(((first?.quantity ?? 0) * 5000) / 100).toFixed(2)}`);
    await wait(1000);
    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(values("price")[0]).toBe("50");
    expect(bar()).toContain("Draft saved.");
  });

  it("Given Send is pressed right after typing, then the draft is saved and the check asks", async () => {
    await draft();
    await type("price", "50", 0);
    await press(button("Send to Sarah"));
    await wait(1000);
    expect(sentTo("editInvoice")).toHaveLength(1);
    expect(check()).not.toBeNull();
    expect(sentTo("sendInvoice")).toHaveLength(0);
  });

  it("Given the job was paid at the close, then it says so", async () => {
    server.jobStatus = "done";
    const getJobMoney = () => ok({ money: { paymentMethod: "venmo" } });
    await openOver(InvoicePage, { getJobMoney }, invoice({ status: "draft" }));
    expect(shown()).toContain("Already paid, Venmo");
  });

  it("Given no connection, then nothing is sent and the bar says it saves later", async () => {
    await draft();
    goOffline();
    await type("price", "50", 0);
    await wait(1000);
    expect(sentTo("editInvoice")).toHaveLength(0);
    expect(bar()).toContain("It saves once you're back online.");
  });

  it("Given a sent invoice, then the paper shows, with no bar", async () => {
    await openWith(InvoicePage, invoice({ status: "sent" }));
    expect(host.querySelector(".priced-bar")).toBeNull();
    expect(button("Mark as paid")).toBeDefined();
  });
});
