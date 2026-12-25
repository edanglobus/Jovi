import { describe, expect, it } from "vitest";
import { callUrl, isOddPhone, phoneSchema, smsUrl, toE164, typedPhone, whatsAppUrl } from "./index";

const normalized = (input: string) => {
  const result = toE164(input);
  return result.ok ? result.value : result.error;
};

describe("toE164: normalize", () => {
  it('Given "(555) 123-4567", when it is normalized, then it is "+15551234567"', () => {
    expect(normalized("(555) 123-4567")).toBe("+15551234567");
  });

  it('Given "5551234567", when it is normalized, then it is the same as "(555) 123-4567"', () => {
    expect(normalized("5551234567")).toBe(normalized("(555) 123-4567"));
  });

  it('Given "1-555-123-4567" or "+1 555 123 4567", when it is normalized, then it is "+15551234567"', () => {
    expect(normalized("1-555-123-4567")).toBe("+15551234567");
    expect(normalized("+1 555 123 4567")).toBe("+15551234567");
  });

  it('Given "555.123.4567" with spaces around it, when it is normalized, then it is "+15551234567"', () => {
    expect(normalized("  555.123.4567 ")).toBe("+15551234567");
  });

  it('Given an international number "+972 50-123-4567", when it is normalized, then it is "+972501234567"', () => {
    expect(normalized("+972 50-123-4567")).toBe("+972501234567");
  });
});

describe("toE164: reject", () => {
  it("Given an empty phone or only spaces, when it is normalized, then it fails with `phone_missing`", () => {
    expect(normalized("")).toBe("phone_missing");
    expect(normalized("   ")).toBe("phone_missing");
  });

  it('Given letters or other signs like "555-CALL-NOW" or "555 123 4567 x2", when it is normalized, then it fails with `phone_invalid`', () => {
    expect(normalized("555-CALL-NOW")).toBe("phone_invalid");
    expect(normalized("555 123 4567 x2")).toBe("phone_invalid");
    expect(normalized("555#123#4567")).toBe("phone_invalid");
    expect(normalized("+")).toBe("phone_invalid");
    expect(normalized("1+5551234567")).toBe("phone_invalid");
    expect(normalized("()")).toBe("phone_invalid");
  });

  it('Given a number without "+" that is not 10 digits or 11 digits starting with 1, when it is normalized, then it fails with `phone_invalid`', () => {
    expect(normalized("555123456")).toBe("phone_invalid");
    expect(normalized("25551234567")).toBe("phone_invalid");
    expect(normalized("155512345678")).toBe("phone_invalid");
  });

  it("Given a US number whose area code starts with 0 or 1, when it is normalized, then it fails with `phone_invalid`", () => {
    expect(normalized("0551234567")).toBe("phone_invalid");
    expect(normalized("1551234567")).toBe("phone_invalid");
    expect(normalized("+1 155 123 4567")).toBe("phone_invalid");
  });

  it('Given a "+" number with fewer than 8 or more than 15 digits, or starting with 0, when it is normalized, then it fails with `phone_invalid`', () => {
    expect(normalized("+4412345")).toBe("phone_invalid");
    expect(normalized("+44123456")).toBe("+44123456");
    expect(normalized("+4412345678901234")).toBe("phone_invalid");
    expect(normalized("+441234567890123")).toBe("+441234567890123");
    expect(normalized("+0123456789")).toBe("phone_invalid");
  });

  it('Given a bracket right after "+" like "+(555) 123-4567", when it is normalized, then it fails with `phone_invalid`', () => {
    expect(normalized("+(555) 123-4567")).toBe("phone_invalid");
    expect(normalized(" + (555) 123-4567")).toBe("phone_invalid");
  });

  it('Given "+1 (555) 123-4567" pasted from contacts, when it is normalized, then it is "+15551234567"', () => {
    expect(normalized("+1 (555) 123-4567")).toBe("+15551234567");
  });
});

// Spec: agent-os/specs/2026-12-22-2003-job-drawer-custom-fields (B370, Call link)
describe("callUrl", () => {
  it("Given an E.164 number, when `callUrl` is asked, then it is `tel:` and the number (shared by web and phone)", () => {
    expect(callUrl("+15551112222")).toBe("tel:+15551112222");
  });
});

describe("phoneSchema", () => {
  it("Given a phone field in an API body, when it is parsed with `phoneSchema`, then the value is E.164 and a bad phone fails validation", () => {
    expect(phoneSchema.parse("(555) 123-4567")).toBe("+15551234567");
    const bad = phoneSchema.safeParse("555-CALL-NOW");
    expect(bad.success).toBe(false);
    const issue = bad.error?.issues[0];
    expect(issue?.message).toBe("Enter a valid phone number");
    expect(issue?.code === "custom" && issue.params?.code).toBe("phone_invalid");
    expect(phoneSchema.safeParse(5551234567).success).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-23-0045-web-invite-form-panel (Sending), shared with the phone app (B480).
describe("message links", () => {
  const message = "Bright & Co invited you: https://app.example.com/join#t=a_b-1";

  it("Given Text, then the `sms:` link has the number and the message with the link, in the form iPhone and Android both read", () => {
    const [to, body] = smsUrl("+15125550163", message).split("?&body=");

    expect(to).toBe("sms:+15125550163");
    expect(body).not.toMatch(/[\s&#+]/);
    expect(decodeURIComponent(body ?? "")).toBe(message);
  });

  it("Given WhatsApp, then the `wa.me` link has the full number in digits and the message with the link", () => {
    const url = new URL(whatsAppUrl("+15125550163", message));

    expect(`${url.origin}${url.pathname}`).toBe("https://wa.me/15125550163");
    expect(url.searchParams.get("text")).toBe(message);
    expect(url.hash).toBe("");
  });
});

// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B621)
describe("typedPhone", () => {
  it.each([
    ["", ""],
    ["718", "718"],
    ["7185", "718-5"],
    ["7185550", "718-555-0"],
    ["7185550142", "718-555-0142"],
  ])("Given the digits %j typed, then the text is %j", (typed, shown) => {
    expect(typedPhone(typed)).toBe(shown);
  });

  it.each(["+1 (718) 555-0142", "17185550142", "+17185550142", "(718) 555 0142", " 718.555.0142 "])(
    "Given %j pasted, then it is 718-555-0142",
    (pasted) => {
      expect(typedPhone(pasted)).toBe("718-555-0142");
    },
  );

  it.each(["+972501234567", "+1", "+1718555", "555-CALL", "71855501423", "1718"])(
    "Given %j, then it stays as typed",
    (typed) => {
      expect(typedPhone(typed)).toBe(typed);
    },
  );

  it("Given the digit after a dash is deleted, then no dash is left behind", () => {
    expect(typedPhone("718-")).toBe("718");
    expect(typedPhone("718-555-")).toBe("718-555");
  });
});

// Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640)
describe("isOddPhone", () => {
  it("Given ten digits or more that are no phone number, then it is odd", () => {
    expect(["1324569865", "71855501421", "0185550142"].map(isOddPhone)).toEqual([true, true, true]);
  });

  it("Given a good number or one still being typed, then it is not", () => {
    const fine = ["", "132456", "718-555-014", "718-555-0142", "+1 718 555 0142", "+972501234567"];

    expect(fine.filter(isOddPhone)).toEqual([]);
  });
});
