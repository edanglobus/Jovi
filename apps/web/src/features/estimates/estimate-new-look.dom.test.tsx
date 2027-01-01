// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959, design picture 40): the estimate in the new look. The total
// counts while you type, the draft saves itself, the email is typed here, and one button says what is missing.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  CUSTOMER,
  check,
  client,
  errorOf,
  estimate,
  failed,
  field,
  fillItem,
  goOffline,
  goOnline,
  held,
  host,
  OWNER,
  ok,
  open,
  press,
  real,
  savedByAnother,
  sentTo,
  server,
  setUp,
  shown,
  signedIn,
  tearDown,
  type,
  values,
  wait,
  words,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: "on" }) }));

beforeEach(() => {
  setUp();
  signedIn({ businesses: { [A]: [...OWNER, "customer.edit"] } });
});
afterEach(tearDown);

const bar = () => words(host.querySelector(".priced-bar"));
const pause = () => wait(1000);
const email = () => host.querySelector<HTMLInputElement>('input[name="email"]');
async function typeEmail(text: string) {
  const input = email();
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  const { act } = await import("react");
  act(() => {
    set?.call(input, text);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("the title and the amounts", () => {
  it("Given a job, then the title names the customer and the line under it the job and the address", async () => {
    await open(EstimatePage);
    expect(words(host.querySelector("h1"))).toBe("Estimate for Sarah Miller");
    expect(shown()).toContain("Smart lock install, 12 Oak St");
  });

  it("Given an item is typed, then its total and the whole total count at once, with nothing sent", async () => {
    await open(EstimatePage);
    await fillItem("Safe opening", "2", "110");
    await press(button("Change, Tax"));
    await type("taxPercent", "10");
    expect(shown()).toContain("$220.00");
    expect(shown()).toContain("$242.00");
    expect(sentTo("createEstimate")).toHaveLength(0);
  });
});

describe("the draft saves itself", () => {
  it("Given a pause after typing, then it is saved once, and every field stays as it was typed", async () => {
    await open(EstimatePage);
    await fillItem("Safe opening", "", "220");
    expect(bar()).toContain("Saving…");
    await pause();
    await pause();
    expect(sentTo("createEstimate")).toHaveLength(1);
    expect(values("price")).toEqual(["220"]);
    expect(values("quantity")).toEqual([""]);
    expect(bar()).toContain("Draft saved.");
  });

  it("Given a new empty item, then it stays there and nothing more is saved; its words are saved with the next pause", async () => {
    server.estimates = [estimate({ lines: [{ text: "Rekey", quantity: 1, unitCents: 9000 }] })];
    await open(EstimatePage);
    await press(button("Add an item"));
    await pause();
    expect(values("text")).toEqual(["Rekey", ""]);
    expect(sentTo("editEstimate")).toHaveLength(0);
    await type("text", "Key", 1);
    await pause();
    // No price yet: it waits.
    expect(sentTo("editEstimate")).toHaveLength(0);
    expect(bar()).toContain("Not saved yet.");
    await type("price", "5", 1);
    await pause();
    expect(sentTo("editEstimate")).toHaveLength(1);
  });

  it("Given no connection, then it says it saves later, and does once it is back", async () => {
    await open(EstimatePage);
    goOffline();
    await fillItem("Rekey", "1", "90");
    await pause();
    expect(sentTo("createEstimate")).toHaveLength(0);
    expect(bar()).toContain("It saves once you're back online.");
    goOnline();
    await pause();
    expect(sentTo("createEstimate")).toHaveLength(1);
  });

  it("Given someone else saved it, then the typed text stays and it stops saving", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);
    savedByAnother();
    await type("price", "99", 0);
    await pause();
    await pause();
    expect(shown()).toContain("This estimate changed since you opened it");
    expect(field("price", 0).value).toBe("99");
    const tries = sentTo("editEstimate").length;
    await pause();
    expect(sentTo("editEstimate")).toHaveLength(tries);
  });

  it("Given a refused save, then it tries again only after something else is typed", async () => {
    server.estimates = [estimate()];
    server.answers.editEstimate = () => failed(422, "total_too_large");
    await open(EstimatePage);
    await type("price", "99", 0);
    await pause();
    await pause();
    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(bar()).toContain("Not saved yet.");
    server.answers = {};
    await type("price", "98", 0);
    await pause();
    expect(sentTo("editEstimate")).toHaveLength(2);
    expect(bar()).toContain("Draft saved.");
  });
});

describe("the one button", () => {
  it("Given nothing typed, then it asks for an item; with an item and an email it says who it goes to", async () => {
    await open(EstimatePage);
    expect((button("Add an item to send") as HTMLButtonElement).disabled).toBe(true);
    await fillItem("Rekey", "1", "90");
    expect(button("Send to Sarah")).toBeDefined();
  });

  it("Given Send is pressed while the draft is being saved, then it waits for it and asks about the saved total", async () => {
    const late = held();
    await open(EstimatePage);
    await fillItem("Rekey", "1", "90");
    server.answers.createEstimate = late.answer;
    await pause();
    await press(button("Send to Sarah"));
    expect(check()).toBeNull();
    server.answers = {};
    late.release(await real("createEstimate", sentTo("createEstimate")[0] ?? {}));
    await pause();
    expect(words(check())).toContain("$90.00");
    expect(sentTo("sendEstimate")).toHaveLength(0);
  });

  it("Given no email, then it is typed here, saved on the customer, and Send goes on", async () => {
    server.email = null;
    server.answers.editCustomer = ({ body }) => {
      server.email = body?.email as string;
      const read = real("getCustomer", {}) as { value: { customer: object } };
      return ok(read.value);
    };
    server.estimates = [estimate()];
    await open(EstimatePage);
    expect(shown()).toContain("Sarah has no email yet. We save it for next time.");
    expect((button("Add an email to send") as HTMLButtonElement).disabled).toBe(true);

    await typeEmail("sarah@");
    await press(button("Send to Sarah"));
    expect(errorOf(email() as HTMLElement)).toBe("Enter a valid email.");
    await typeEmail("sarah@example.com");
    await press(button("Send to Sarah"));
    expect(sentTo("editCustomer")).toEqual([
      { params: { customerId: CUSTOMER }, body: { businessId: A, email: "sarah@example.com" } },
    ]);
    expect(email()).toBeNull();
    expect(words(check())).toContain("Send E-1007");
  });

  it("Given the email can't be saved, then it says so, keeps it, and sends nothing", async () => {
    server.email = null;
    server.answers.editCustomer = () => failed(500, "internal");
    server.estimates = [estimate()];
    await open(EstimatePage);
    await typeEmail("sarah@example.com");
    await press(button("Send to Sarah"));
    expect(errorOf(email() as HTMLElement)).toBe("The email wasn't saved. Try again.");
    expect(email()?.value).toBe("sarah@example.com");
    expect(check()).toBeNull();
  });

  it("Given who may not change customers, then it says to ask the owner, with no field", async () => {
    signedIn({ businesses: { [A]: OWNER } });
    server.email = null;
    server.estimates = [estimate()];
    await open(EstimatePage);
    expect(shown()).toContain("Ask the business owner to add one.");
    expect(email()).toBeNull();
  });
});

it("Given a sent estimate, then there is no bar and no field, and a new version can be made", async () => {
  server.estimates = [estimate({ status: "sent" })];
  await open(EstimatePage);
  expect(host.querySelector(".priced-bar")).toBeNull();
  expect(values("text")).toEqual([]);
  expect(button("Make a new version")).toBeDefined();
  expect(client.isFetching()).toBe(0);
});
