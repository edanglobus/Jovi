// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Build and save a draft" and the keyboard line.
// The page on a test router with the real AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { estimateLimits } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  errorOf,
  estimate,
  failed,
  field,
  fields,
  fillItem,
  held,
  host,
  JOB,
  offlineFailure,
  open,
  press,
  real,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  tearDown,
  type,
  values,
  words,
  writes,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const remove = (item: string) =>
  [...host.querySelectorAll("button")].find((one) => {
    const name = one.getAttribute("aria-label") ?? words(one);
    return name.includes("Remove") && name.includes(item);
  });
const keys = (id: string) => sentTo(id).map((one) => one.idempotencyKey);

describe("build and save a draft", () => {
  it("Given an open job with no estimate, when the page opens, then it shows an empty form, valid for 30 and tax empty, and no create call is sent", async () => {
    await open(EstimatePage);

    expect(values("text")).toEqual([""]);
    expect(values("price")).toEqual([""]);
    expect(values("note")).toEqual([""]);
    expect(values("validDays")).toEqual(["30"]);
    expect(values("taxPercent")).toEqual([""]);
    expect(writes()).toEqual([]);
  });

  it("Given a filled form, when Save draft is pressed, then createEstimate is sent once with the checked body, and the page shows the answer's number, Draft and totals", async () => {
    await open(EstimatePage);
    await fillItem("Rekey cylinder", "2", "45");
    await type("taxPercent", "8.25");

    await press(button("Save draft"));

    expect(sentTo("createEstimate")).toHaveLength(1);
    expect(sentTo("createEstimate")[0]).toMatchObject({
      params: { jobId: JOB },
      body: {
        businessId: A,
        lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }],
        taxBasisPoints: 825,
        validDays: 30,
      },
    });
    for (const part of ["E-1007", "Draft", "$90.00", "$7.43", "$97.43"]) {
      expect(shown()).toContain(part);
    }
  });

  it("Given a saved draft, when lines, tax, valid for or the note change and Save draft is pressed, then editEstimate is sent with all the lines and the page shows the answer's totals", async () => {
    server.estimates = [estimate()];
    const seenAt = server.estimates[0]?.updatedAt;
    await open(EstimatePage);
    await type("price", "50");
    await type("taxPercent", "0");
    await type("validDays", "14");
    await type("note", "New note");

    await press(button("Save draft"));

    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(sentTo("editEstimate")[0]?.body).toEqual({
      businessId: A,
      lines: [
        { text: "Rekey cylinder", quantity: 2, unitCents: 5000 },
        { text: "Smart lock (Schlage Encode)", quantity: 1, unitCents: 24_900 },
        { text: "Install labor", quantity: 1, unitCents: 9500 },
      ],
      taxBasisPoints: 0,
      validDays: 14,
      note: "New note",
      updatedAt: seenAt,
    });
    expect(shown()).toContain("$444.00");
    expect(shown()).not.toContain("$469.81");
  });

  it('Given a draft with a total of 46981, when the owner changes a price and hasn\'t saved, then every amount that could change reads "—" with "Save to see the new total"; after the save they are the API\'s', async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);
    expect(shown()).toContain("$469.81");

    await type("price", "50");

    expect(shown()).toContain("Save to see the new total");
    expect(shown()).toContain("—");
    for (const old of ["$90.00", "$434.00", "$35.81", "$469.81"]) {
      expect(shown()).not.toContain(old);
    }
    await press(button("Save draft"));
    expect(shown()).not.toContain("Save to see the new total");
    for (const now of ["$100.00", "$444.00", "$36.63", "$480.63"]) {
      expect(shown()).toContain(now);
    }
  });

  it("Given a field with a problem, when Save draft is pressed, then nothing is sent, the field says what is wrong and gets the focus", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);
    await type("quantity", "0", 1);

    await press(button("Save draft"));

    expect(writes()).toEqual([]);
    expect(errorOf(field("quantity", 1))).not.toBe("");
    expect(errorOf(field("quantity", 0))).toBe("");
    expect(field("quantity", 1).getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field("quantity", 1));
  });

  it("Given 50 lines, when the form shows, then Add item is off; removing a line turns it on", async () => {
    const lines = Array.from({ length: estimateLimits.maxLines }, (_, i) => ({
      text: `Item ${i + 1}.`,
      quantity: 1,
      unitCents: 100,
    }));
    server.estimates = [estimate({ lines })];
    await open(EstimatePage);
    expect(button("Add item")?.disabled).toBe(true);

    await press(remove("Item 50."));

    expect(fields("text")).toHaveLength(49);
    expect(button("Add item")?.disabled).toBe(false);
  });

  it("Given 422 total_too_large, when a save fails, then a line says the total is too high and the form keeps what was typed", async () => {
    server.estimates = [estimate()];
    server.answers.editEstimate = () => failed(422, "total_too_large");
    await open(EstimatePage);
    await type("price", "99000");

    await press(button("Save draft"));

    expect(shown()).toMatch(/total is (too high|above)/i);
    expect(field("price").value).toBe("99000");
  });

  it("Given a save that fails on the network, when Try again is pressed with the same form, then it sends the same Idempotency-Key; after a change it sends a new one", async () => {
    server.answers.createEstimate = offlineFailure;
    await open(EstimatePage);
    await fillItem("Rekey cylinder", "2", "45");
    await press(button("Save draft"));

    await press(button("Try again"));
    await type("price", "50");
    await press(button("Save draft"));

    const [first, again, afterChange] = keys("createEstimate");
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(afterChange).toBeTruthy();
    expect(afterChange).not.toBe(first);
  });

  it("Given an edit that landed but its answer got lost, when Try again is pressed, then it counts as saved: no second edit and no banner about someone else", async () => {
    server.estimates = [estimate()];
    server.answers.editEstimate = (input) => {
      real("editEstimate", input);
      return offlineFailure();
    };
    await open(EstimatePage);
    await type("price", "50");
    await press(button("Save draft"));

    await press(button("Try again"));

    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(shown()).not.toMatch(/changed since/i);
    expect(shown()).toContain("$480.63");
    expect(button("Save draft")?.disabled).toBe(true);
  });

  it("Given text typed while a save runs, when the save answers, then the new text stays, still unsaved", async () => {
    server.estimates = [estimate()];
    const save = held();
    server.answers.editEstimate = save.answer;
    await open(EstimatePage);
    await type("price", "50");
    await press(button("Save draft"));
    await type("note", "Typed later");

    save.release(real("editEstimate", sentTo("editEstimate")[0] ?? {}));
    await settle();

    expect(field("note").value).toBe("Typed later");
    expect(button("Save draft")?.disabled).toBe(false);
    server.answers = {};
    await press(button("Save draft"));
    expect(shown()).not.toMatch(/changed since/i);
    expect(sentTo("editEstimate")[1]?.body).toMatchObject({ note: "Typed later" });
  });

  it("Given a save is running, when Save draft is pressed again, then nothing more is sent", async () => {
    const save = held();
    server.answers.createEstimate = save.answer;
    await open(EstimatePage);
    await fillItem("Rekey cylinder", "2", "45");
    await press(button("Save draft"));

    button("Save draft")?.click();
    await settle();

    expect(sentTo("createEstimate")).toHaveLength(1);
    server.answers = {};
    save.release(real("createEstimate", sentTo("createEstimate")[0] ?? {}));
    await settle();
    expect(shown()).toContain("E-1007");
  });
});

describe("small windows and access", () => {
  it("Given a keyboard, when the owner adds or removes an item, then the focus goes to the new item's text, or to the item before the removed one; every field has a label and each remove button names its item", async () => {
    server.estimates = [estimate()];
    await open(EstimatePage);

    await press(button("Add item"));

    expect(document.activeElement).toBe(field("text", 3));
    await press(remove("Smart lock (Schlage Encode)"));
    expect(document.activeElement).toBe(field("text", 0));
    expect(remove("Rekey cylinder")).toBeDefined();
    expect(remove("Install labor")).toBeDefined();
    for (const one of host.querySelectorAll<HTMLInputElement>("input, textarea")) {
      const label = one.getAttribute("aria-label") ?? words(one.labels?.[0]);
      expect([one.name, label !== ""]).toEqual([one.name, true]);
    }
  });
});
