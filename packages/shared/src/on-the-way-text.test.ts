// Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686), "The words of the text": what the tech
// or the owner sends from their own phone when the customer got no message from us.
import { describe, expect, it } from "vitest";
import { firstNameOf, onTheWayText, smsUrl } from "./index";

type Ask = Parameters<typeof onTheWayText>[0];

const ask = (parts: Partial<Ask> = {}): Ask => ({
  customerName: "Kevin Brooks",
  businessName: "Lock Pros",
  who: "me",
  ...parts,
});
const dani = { techName: "Dani" };
const noName = { techName: null };

describe("the on the way text", () => {
  it.each<[string, Partial<Ask>, string]>([
    ["both", {}, "Hi Kevin, this is Lock Pros. I'm on the way to you."],
    ["no customer", { customerName: null }, "Hi, this is Lock Pros. I'm on the way to you."],
    ["no business", { businessName: null }, "Hi Kevin, I'm on the way to you."],
    ["none", { customerName: null, businessName: null }, "Hi, I'm on the way to you."],
    [
      "names of spaces only",
      { customerName: "  ", businessName: " " },
      "Hi, I'm on the way to you.",
    ],
    [
      "names with spaces around",
      { customerName: "  Kevin   Brooks ", businessName: " Lock Pros " },
      "Hi Kevin, this is Lock Pros. I'm on the way to you.",
    ],
    ["a tech", { who: dani }, "Hi Kevin, this is Lock Pros. Dani is on the way to you."],
    [
      "a tech with two names",
      { who: { techName: "Dani Reyes" } },
      "Hi Kevin, this is Lock Pros. Dani is on the way to you.",
    ],
    [
      "a tech and no business",
      { who: dani, businessName: null },
      "Hi Kevin, Dani is on the way to you.",
    ],
    [
      "a tech with no name",
      { who: noName },
      "Hi Kevin, this is Lock Pros. Your technician is on the way to you.",
    ],
    [
      "a tech with no name and no business",
      { who: noName, businessName: null },
      "Hi Kevin, your technician is on the way to you.",
    ],
  ])(
    "Given a customer's name or none, and a business name or none (%s), then the text has no empty place, no double space and only the first name",
    (_what, parts, expected) => {
      const text = onTheWayText(ask(parts));

      expect(text).toBe(expected);
    },
  );

  it.each(["Zoë 🔑 Park", "🔑 Zoë", "יוסי כהן", "Tom&Ann Lee"])(
    "Given a name with an emoji, Hebrew or `&` (%s), then the `sms:` link carries the text whole",
    (customerName) => {
      const text = onTheWayText(ask({ customerName, businessName: "Key & Co 🔑 מנעולים" }));

      const [to, body = ""] = smsUrl("+15125550163", text).split("?&body=");

      expect(to).toBe("sms:+15125550163");
      expect(body).not.toMatch(/[\s&#+]/);
      expect(decodeURIComponent(body)).toBe(text);
      expect(text).toBe(
        `Hi ${firstNameOf(customerName)}, this is Key & Co 🔑 מנעולים. I'm on the way to you.`,
      );
    },
  );
});

describe("the first name", () => {
  it.each([
    ["Kevin Brooks", "Kevin"],
    ["  Kevin   Brooks ", "Kevin"],
    ["  ", ""],
    [null, ""],
    [undefined, ""],
  ])("Given the name %j, then the first name is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });
});
