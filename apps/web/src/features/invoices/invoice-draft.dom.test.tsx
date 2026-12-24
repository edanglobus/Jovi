// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Edit a draft" and the keyboard line for items.
// The page on a test router with the real AuthGate; markup assumed in test/invoice-page.fake.tsx.
import { estimateLimits } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  cardOf,
  check,
  DESIGN_LINES,
  EMAIL,
  errorOf,
  failed,
  field,
  fields,
  held,
  host,
  invoice,
  invoiceWrites,
  isOff,
  last,
  news,
  offlineFailure,
  openWith,
  press,
  real,
  removeButton,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  TOTAL,
  tearDown,
  type,
  values,
  words,
} from "../../../test/invoice-page.fake";
import { InvoicePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/invoice-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const draft = (parts: Parameters<typeof invoice>[0] = {}) =>
  openWith(InvoicePage, invoice({ status: "draft", ...parts }));
const save = () => press(button("Save draft"));

describe("edit a draft", () => {
  it("Given a draft, when the page opens, then its items, tax and note are fields, Send to shows the customer's name, email and address, and Save draft is off", async () => {
    await draft({ billTo: { name: "Sarah Miller", address: "12 Oak St" } });

    expect(values("text")).toEqual(DESIGN_LINES.map((one) => one.text));
    expect(values("quantity")).toEqual(["2", "1", "1"]);
    expect(fields("price")).toHaveLength(3);
    expect(values("taxPercent")).toEqual(["8.25%"]);
    expect(values("note")).toEqual(["Thank you for your business."]);
    // Only an estimate has it.
    expect(fields("validDays")).toEqual([]);
    for (const part of ["Sarah Miller", EMAIL, "12 Oak St"]) {
      expect(words(cardOf("Send to"))).toContain(part);
    }
    expect(isOff("Save draft")).toBe(true);
    expect(isOff("Send by email")).toBe(false);
  });

  it("Given changed items, tax or note, when Save draft is pressed, then `editInvoice` is sent once with all the lines, the tax in basis points and the note, and the page shows the answer's totals", async () => {
    await draft();
    await type("price", "50");
    await type("taxPercent", "0");
    await type("note", "New note");

    await save();

    expect(sentTo("editInvoice")).toMatchObject([{ params: { invoiceId: last().id } }]);
    expect(sentTo("editInvoice")[0]?.body).toEqual({
      businessId: A,
      updatedAt: expect.any(String),
      lines: [
        { text: "Rekey cylinder", quantity: 2, unitCents: 5000 },
        { text: "Smart lock (Schlage Encode)", quantity: 1, unitCents: 24_900 },
        { text: "Install labor", quantity: 1, unitCents: 9500 },
      ],
      taxBasisPoints: 0,
      note: "New note",
    });
    expect(shown()).toContain("$444.00");
    expect(shown()).not.toContain(TOTAL);
    expect(isOff("Save draft")).toBe(true);
  });

  it("Given an emptied note, when the draft is saved, then the body's note is empty", async () => {
    await draft();
    await type("note", "");

    await save();

    expect(sentTo("editInvoice").map((one) => one.body?.note)).toEqual([""]);
    expect(last().note).toBeNull();
    expect(values("note")).toEqual([""]);
  });

  it('Given a draft with a total of 46981, when a price or the tax changes, then every amount that could change reads "—" with "Save to see the new total"; after the save they are the API\'s, and a changed note alone keeps them', async () => {
    const cases = [
      [
        "price",
        "50",
        ["$90.00", "$434.00", "$35.81", TOTAL],
        ["$100.00", "$444.00", "$36.63", "$480.63"],
      ],
      ["taxPercent", "10", ["$35.81", TOTAL], ["$434.00", "$43.40", "$477.40"]],
    ] as const;
    for (const [name, text, old, now] of cases) {
      await draft();
      for (const amount of old) expect(shown()).toContain(amount);

      await type(name, text);

      expect(shown()).toContain("Save to see the new total");
      expect(shown()).toContain("—");
      for (const amount of old) expect(shown()).not.toContain(amount);
      await save();
      expect(shown()).not.toContain("Save to see the new total");
      for (const amount of now) expect(shown()).toContain(amount);
    }
    await draft();
    await type("note", "Only words");
    expect(shown()).toContain(TOTAL);
    expect(shown()).not.toContain("Save to see the new total");
  });

  it("Given a field with a problem, when Save draft or Send by email is pressed, then nothing is sent, the field says what is wrong and gets the focus", async () => {
    for (const action of ["Save draft", "Send by email"]) {
      await draft();
      await type("quantity", "0", 1);

      await press(button(action));

      expect(invoiceWrites()).toEqual([]);
      expect(check()).toBeNull();
      expect(errorOf(field("quantity", 1))).not.toBe("");
      expect(errorOf(field("quantity", 0))).toBe("");
      expect(document.activeElement).toBe(field("quantity", 1));
    }
  });

  it("Given 50 items, when the form shows, then Add item is off; removing one turns it on", async () => {
    const lines = Array.from({ length: estimateLimits.maxLines }, (_, at) => ({
      text: `Item ${at + 1}.`,
      quantity: 1,
      unitCents: 100,
      totalCents: 100,
    }));
    await draft({ lines });
    expect(isOff("Add item")).toBe(true);

    await press(removeButton("Item 50."));

    expect(fields("text")).toHaveLength(49);
    expect(isOff("Add item")).toBe(false);
  });

  it("Given 422 total_too_large, when a save answers it, then a line says the total is too high and the typed text stays", async () => {
    await draft();
    server.answers.editInvoice = () => failed(422, "total_too_large");
    await type("price", "99000");

    await save();

    expect(news()).toMatch(/total is too high/i);
    expect(field("price").value).toBe("99000");
    expect(isOff("Save draft")).toBe(false);
  });

  it("Given a save is running, when Save draft is pressed again, then nothing more is sent; text typed meanwhile stays and is still unsaved", async () => {
    await draft();
    const late = held();
    server.answers.editInvoice = late.answer;
    await type("price", "50");
    const pressed = button("Save draft");
    await press(pressed);

    await press(pressed);
    await type("note", "Typed later");

    expect(sentTo("editInvoice")).toHaveLength(1);
    late.release(real("editInvoice", sentTo("editInvoice")[0] ?? {}));
    await settle();
    expect(values("note")).toEqual(["Typed later"]);
    expect(isOff("Save draft")).toBe(false);
    server.answers = {};
    await save();
    expect(sentTo("editInvoice")).toHaveLength(2);
    expect(last().note).toBe("Typed later");
  });

  it("Given a save that fails on the network, when it answers, then the typed text stays and Try again saves it", async () => {
    await draft();
    server.answers.editInvoice = offlineFailure;
    await type("note", "My words");
    await save();
    expect(values("note")).toEqual(["My words"]);
    expect(isOff("Save draft")).toBe(false);
    server.answers = {};

    await press(button("Try again"));

    expect(sentTo("editInvoice")).toHaveLength(2);
    expect(last().note).toBe("My words");
    expect(isOff("Save draft")).toBe(true);
  });

  // B570 replaces the B562 line.
  it("Given a save that landed but whose answer got lost, when Try again is pressed, then the second editInvoice is refused with invoice_changed, the page shows it as saved and no banner says it changed", async () => {
    await draft();
    const answered: unknown[] = [];
    server.answers.editInvoice = (input) => {
      answered.push(real("editInvoice", input));
      return answered.length === 1 ? offlineFailure() : answered.at(-1);
    };
    await type("price", "50");
    await save();

    await press(button("Try again"));

    expect(sentTo("editInvoice")).toHaveLength(2);
    expect(answered[1]).toEqual(failed(409, "invoice_changed"));
    expect(shown()).not.toMatch(/changed since/i);
    expect(shown()).toContain("$480.63");
    expect(isOff("Save draft")).toBe(true);
  });
});

describe("access", () => {
  it("Given a keyboard, when an item is added or removed, then the focus goes to the new item's text, or to the item before the removed one; every field has a label and each remove button names its item", async () => {
    await draft();

    await press(button("Add item"));

    expect(document.activeElement).toBe(field("text", 3));
    await press(removeButton("Smart lock (Schlage Encode)"));
    expect(document.activeElement).toBe(field("text", 0));
    expect(removeButton("Rekey cylinder")).toBeDefined();
    expect(removeButton("Install labor")).toBeDefined();
    for (const one of host.querySelectorAll<HTMLInputElement>("input, textarea")) {
      const label = one.getAttribute("aria-label") ?? words(one.labels?.[0]);
      expect([one.name, label !== ""]).toEqual([one.name, true]);
    }
  });
});
