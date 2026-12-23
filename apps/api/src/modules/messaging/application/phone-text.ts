import { formatUsPhone, type PhoneE164 } from "@jovi/shared";

/** "(512) 555-0100" for a US number, as saved otherwise. */
export const phoneText = (phone: string) =>
  formatUsPhone(phone as PhoneE164).replace(/^\+1 (?=\()/, "");
