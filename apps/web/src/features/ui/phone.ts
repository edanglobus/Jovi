// Phone words every owner table shows (moved down from customers for team, B103).
import { usPhoneText } from "@jovi/shared";

/** "718-555-0142": the design shows US phones without the +1. None (B132: optional) is "". */
export const phoneText = (phone: string | null): string =>
  phone === null ? "" : usPhoneText(phone);
