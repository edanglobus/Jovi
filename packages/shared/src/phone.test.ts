import { describe, expect, it } from "vitest";
import { e164PhoneSchema, toE164 } from "./phone";

const value = (input: string) => {
  const result = toE164(input);
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.value;
};

describe("toE164: normalize", () => {
  it('given "(555) 123-4567" and "5551234567", when they are normalized, then both become "+15551234567"', () => {
    expect(value("(555) 123-4567")).toBe("+15551234567");
    expect(value("5551234567")).toBe("+15551234567");
  });

  it('given a US number with a leading 1, like "1-555-123-4567", when it is normalized, then it becomes "+15551234567"', () => {
    expect(value("1-555-123-4567")).toBe("+15551234567");
    expect(value("15551234567")).toBe("+15551234567");
  });

  it('given a US number written with + and the country code, like "+1 555 123 4567", when it is normalized, then it becomes "+15551234567"', () => {
    expect(value("+1 555 123 4567")).toBe("+15551234567");
    expect(value("+1 (555) 123-4567")).toBe("+15551234567");
  });

  it('given a number with spaces, dots or dashes, like " 555.123.4567 ", when it is normalized, then the separators are dropped', () => {
    expect(value(" 555.123.4567 ")).toBe("+15551234567");
    expect(value("555 123-4567")).toBe("+15551234567");
  });

  it('given an international number with +, like "+972 52-123-4567", when it is normalized, then it becomes "+972521234567"', () => {
    expect(value("+972 52-123-4567")).toBe("+972521234567");
  });

  it("given a number that is already E.164, when it is normalized again, then it does not change", () => {
    for (const phone of ["+15551234567", "+972521234567"]) {
      expect(value(value(phone))).toBe(phone);
    }
  });
});

describe("toE164: reject", () => {
  const rejects = (input: string) =>
    expect(toE164(input)).toEqual({ ok: false, error: "phone_invalid" });

  it("given an empty or blank phone, when it is normalized, then it fails with phone_invalid", () => {
    rejects("");
    rejects("   ");
    rejects("+");
  });

  it("given a US number with too few or too many digits, when it is normalized, then it fails with phone_invalid", () => {
    rejects("555123456");
    rejects("55512345678");
    rejects("255512345678");
    rejects("+1555123456");
    rejects("+155512345678");
  });

  it("given a US area code that starts with 0 or 1, when it is normalized, then it fails with phone_invalid", () => {
    rejects("0551234567");
    rejects("1551234567");
    rejects("+11551234567");
  });

  it('given letters or an extension, like "555-CALL-NOW" or "5551234567 ext 2", when it is normalized, then it fails with phone_invalid', () => {
    rejects("555-CALL-NOW");
    rejects("5551234567 ext 2");
    rejects("5551234567#2");
    rejects("555+1234567");
  });

  it("given a + number with fewer than 8 or more than 15 digits, or a country code starting with 0, when it is normalized, then it fails with phone_invalid", () => {
    rejects("+4412345");
    rejects("+4412345678901234");
    rejects("+0441234567890");
  });
});

describe("e164PhoneSchema", () => {
  it("given a phone in any accepted format, when the zod schema parses it, then the value is the E.164 phone", () => {
    expect(e164PhoneSchema.parse("(555) 123-4567")).toBe("+15551234567");
    expect(e164PhoneSchema.parse("+972 52-123-4567")).toBe("+972521234567");
  });

  it("given an invalid phone, when the zod schema parses it, then parsing fails with the message phone_invalid", () => {
    const parsed = e164PhoneSchema.safeParse("555-CALL-NOW");
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("phone_invalid");
    expect(e164PhoneSchema.safeParse(5551234567).success).toBe(false);
  });
});
