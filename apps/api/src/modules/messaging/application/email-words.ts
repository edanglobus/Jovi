// Words every customer email shares (B946): the greeting, the job inside a sentence and the phone to call.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { firstNameOf, usPhoneText } from "@jovi/shared";
import { emailButton } from "../../../platform/email-html";

/** "Hi Grace,", or "Hi," when no name is saved. */
export function helloLine(customerName: string | null | undefined): string {
  const name = firstNameOf(customerName);
  return name ? `Hi ${name},` : "Hi,";
}

/** "Smart lock install" inside a sentence; "ECU reset" stays. */
export const midSentence = (title: string) =>
  /^[A-Z][a-z]/.test(title) ? `${title[0]?.toLowerCase()}${title.slice(1)}` : title;

/** "9 Meisel Ave" of the whole address; null: none saved. */
export const streetOf = (address: string | null | undefined): string | null =>
  address?.split(",")[0]?.trim() || null;

/** The button that calls the business, as html and as a line of text; both empty with no phone. */
export function callButton(business: string, phone: string | null | undefined) {
  if (!phone) return { html: "", text: [] };
  return {
    html: emailButton(`Call ${business}`, `tel:${phone}`),
    text: [`Call ${business}: ${usPhoneText(phone)}`],
  };
}
