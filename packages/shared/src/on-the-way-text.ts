// The text a tech or the owner sends from their own phone when the customer got no message from us
// (B686), for `smsUrl`. Spec: agent-os/specs/2026-12-26-0012-customer-not-told
import { firstNameOf } from "./first-name";

interface OnTheWayAsk {
  customerName: string | null;
  businessName: string | null;
  /** `me`: the person who sends it is on the way. */
  who: "me" | { techName: string | null };
}

/** "Hi Kevin, this is Lock Pros. I'm on the way to you." A name that is not known is left out. */
export function onTheWayText({ customerName, businessName, who }: OnTheWayAsk): string {
  const customer = firstNameOf(customerName);
  const business = businessName?.trim();
  const hi = customer ? `Hi ${customer},` : "Hi,";
  // Inside a sentence "your technician" is small.
  const noName = business ? "Your technician" : "your technician";
  const line = who === "me" ? "I'm" : `${firstNameOf(who.techName) || noName} is`;
  return `${hi} ${business ? `this is ${business}. ` : ""}${line} on the way to you.`;
}
