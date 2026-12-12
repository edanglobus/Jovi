import { z } from "zod";
import { err, ok, type Result } from "./errors";

/** A phone in E.164 form, like "+15551234567". Customers are keyed by it. */
export type E164Phone = string & { readonly __brand: "E164Phone" };

export type PhoneError = "phone_invalid";

// Only digits, an optional leading "+", and separators people type.
const allowedChars = /^\+?[\d\s().-]+$/;
// US/Canada: area code can't start with 0 or 1.
const usNumber = /^[2-9]\d{9}$/;
// E.164: 8 to 15 digits, country code never starts with 0.
const internationalNumber = /^[1-9]\d{7,14}$/;

/**
 * Turns a phone typed by a person into E.164. Without "+" it is read as a US number,
 * because the pilot business is in the US.
 */
export function toE164(input: string): Result<E164Phone, PhoneError> {
  const trimmed = input.trim();
  if (!allowedChars.test(trimmed)) return err("phone_invalid");

  const digits = trimmed.replace(/\D/g, "");

  if (trimmed.startsWith("+")) {
    if (!internationalNumber.test(digits)) return err("phone_invalid");
    // A +1 number must still be a valid US number.
    if (digits.startsWith("1") && !usNumber.test(digits.slice(1))) return err("phone_invalid");
    return ok(`+${digits}` as E164Phone);
  }

  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (!usNumber.test(national)) return err("phone_invalid");
  return ok(`+1${national}` as E164Phone);
}

/** Zod schema for API contracts: accepts any format `toE164` accepts and outputs E.164. */
export const e164PhoneSchema = z.string().transform((input, ctx) => {
  const result = toE164(input);
  if (result.ok) return result.value;
  ctx.addIssue({ code: "custom", message: result.error });
  return z.NEVER;
});
