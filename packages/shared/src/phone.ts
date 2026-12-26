import { z } from "zod";
import { err, ok, type Result } from "./errors";
import { phoneCodeIn, US_CODE } from "./phone-countries";

/** A phone in E.164, like "+15551234567". Customers, invites and login all key on it. */
export type PhoneE164 = string & { readonly __brand: "PhoneE164" };

/** phone_missing: blank input, or only a country's code. phone_invalid: anything else that is not a phone. */
export type PhoneError = "phone_missing" | "phone_invalid";

// People type these between digits; anything else is a mistake we should not guess at.
const separators = /[\s().-]/g;
// US: area codes start with 2-9. Exchanges are not checked: the V0 example "(555) 123-4567" must pass.
const usNumber = /^[2-9]\d{9}$/;
// E.164 allows 15 digits at most; 8 is the shortest real number we accept.
const internationalNumber = /^[1-9]\d{7,14}$/;

// The digit people dial before a number at home, which goes away behind the country's code.
const homePrefix: Record<string, RegExp> = { "7": /^8(?=\d{10}$)/, "36": /^06/ };
// Italy (with San Marino), Ivory Coast, Congo and Benin: the 0 is a part of the number.
const keepsZero = new Set(["39", "378", "225", "242", "229"]);

/** "972" + "0501234567" is 972501234567. */
function withoutHomePrefix(digits: string): string {
  const code = phoneCodeIn(digits);
  if (code === null || code === US_CODE || keepsZero.has(code)) return digits;
  return code + digits.slice(code.length).replace(homePrefix[code] ?? /^0/, "");
}

/** Turns a typed phone into E.164. With no country's code it is a US number (pilot market). */
export function toE164(input: string): Result<PhoneE164, PhoneError> {
  if (input.trim() === "") return err("phone_missing");
  const compact = input.replace(separators, "");

  if (compact.startsWith("+")) {
    // "+(555)" is a typo for a US number, not country 555. Don't guess a country. "+1 (555)" is
    // fine. Reads `input`, not `compact`: the separators step already removed the brackets.
    if (/^\s*\+[\s.-]*\(/.test(input)) return err("phone_invalid");
    const digits = withoutHomePrefix(compact.slice(1));
    if (digits !== "" && phoneCodeIn(digits) === digits) return err("phone_missing");
    if (!internationalNumber.test(digits)) return err("phone_invalid");
    if (digits.startsWith("1") && !usNumber.test(digits.slice(1))) return err("phone_invalid");
    return ok(`+${digits}` as PhoneE164);
  }

  const national = compact.length === 11 && compact.startsWith("1") ? compact.slice(1) : compact;
  if (!usNumber.test(national)) return err("phone_invalid");
  return ok(`+1${national}` as PhoneE164);
}

/**
 * What a phone field shows for typed or pasted text: a US number as "718-555-0142", grouped as it grows.
 * Another country's number, letters or too many digits stay as typed, so a mistake is never hidden.
 */
export function typedPhone(text: string): string {
  const compact = text.replace(separators, "");
  const national = /^(?:\+?1)?([2-9]\d{9})$/.exec(compact)?.[1] ?? compact;
  // A leading 1 may still grow into 1 and ten digits: wait for them.
  if (!/^[02-9]\d{0,9}$/.test(national)) return compact === "" ? "" : text;
  return [national.slice(0, 3), national.slice(3, 6), national.slice(6)].filter(Boolean).join("-");
}

/** A phone field's text as its two parts: the country's code and what stands after it. */
export function splitPhone(text: string): { code: string; number: string } {
  const start = /^\s*(?:\+|00(?=[1-9]))/.exec(text)?.[0];
  const code =
    start === undefined ? null : phoneCodeIn(text.slice(start.length).replace(/\D/g, ""));
  if (start === undefined || code === null) return { code: US_CODE, number: text };
  let rest = text.slice(start.length);
  for (const digit of code) rest = rest.slice(rest.indexOf(digit) + 1);
  const number = rest.replace(/^[\s.)-]+/, "");
  return { code, number: code === US_CODE ? typedPhone(number) : number };
}

/**
 * The field's text for a picked code and what was typed after it. A US number has no code, as before.
 * A whole number that was pasted (`+44…`, `0044…`) keeps its own country.
 */
export function joinPhone(code: string, typed: string): string {
  const whole = /^\s*(?:\+|00)/.test(typed);
  const parts = whole ? splitPhone(typed) : { code, number: typed };
  if (whole && parts.number === typed) return typed;
  return parts.code === US_CODE ? typedPhone(parts.number) : `+${parts.code} ${parts.number}`;
}

/** Long enough to be a phone, but it is none: a field may say so before the form is sent. */
export const isOddPhone = (text: string): boolean =>
  text.replace(/\D/g, "").length >= 10 && !toE164(text).ok;

/** Opens the dialer with this number. */
export const callUrl = (phone: string): string => `tel:${phone}`;

/** Opens Messages with the text typed. `?&body=` is the one form iPhone and Android both read. */
export const smsUrl = (phone: string, message: string): string =>
  `sms:${phone}?&body=${encodeURIComponent(message)}`;

/** Opens a WhatsApp chat with the text typed. The number is digits only, with the country. */
export const whatsAppUrl = (phone: string, message: string): string =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

/** Phone field for API bodies: parses to E.164. A failure has a plain message and the code in params. */
export const phoneSchema = z.string().transform((value, ctx) => {
  const result = toE164(value);
  if (result.ok) return result.value;
  ctx.addIssue({
    code: "custom",
    message: "Enter a valid phone number",
    params: { code: result.error },
  });
  return z.NEVER;
});
