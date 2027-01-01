// The text the owner sends from their own phone when a tech is late to a customer (B957), for `smsUrl`. It says no
// minutes: how late they will be is not known. Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { firstNameOf } from "./first-name";

/** "Hi Owen, this is Bright Home. Chris is running late, and is on the way. Sorry for the wait." */
export function runningLateText({
  customerName,
  businessName,
  techName,
  isOnTheWay,
}: {
  customerName: string | null;
  businessName: string | null;
  techName: string | null;
  isOnTheWay: boolean;
}): string {
  const customer = firstNameOf(customerName);
  const business = businessName?.trim();
  const tech = firstNameOf(techName) || "Your technician";
  return [
    customer ? `Hi ${customer},` : "Hi,",
    business ? `this is ${business}.` : "",
    `${tech} is running late${isOnTheWay ? ", and is on the way" : ""}.`,
    "Sorry for the wait.",
  ]
    .filter(Boolean)
    .join(" ");
}
