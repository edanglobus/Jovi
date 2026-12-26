// The words of the job panel's part for a customer who got no message that somebody is on the way (B686).
// Spec: agent-os/specs/2026-12-26-0012-customer-not-told
import { callUrl, firstNameOf, type JobDetail, onTheWayText, smsUrl } from "@jovi/shared";
import { t } from "../../i18n";

export interface NotTold {
  title: string;
  line: string;
  /** Null when no number is saved. `name` is what a screen reader hears, apart from the head's links. */
  text: { href: string; name: string } | null;
  call: { href: string; name: string } | null;
}

/** Null when there is nothing to tell, or the caller may not see the customer. */
export function notTold(
  { customer, customerNotTold, techId, techName }: JobDetail,
  userId: string | null,
  businessName: string | null,
): NotTold | null {
  if (!customerNotTold || customer === null) return null;
  const isMine = techId !== null && techId === userId;
  const first = firstNameOf(customer.name);
  const inside = first || t("jobs.panel.notTold.theCustomer");
  const atStart = first || t("jobs.panel.notTold.theCustomerFirst");
  const tech = firstNameOf(techName) || t("jobs.panel.notTold.theTech");
  const { phone } = customer;
  const message = onTheWayText({
    customerName: customer.name,
    businessName,
    who: isMine ? "me" : { techName },
  });
  return {
    title: isMine
      ? t("jobs.panel.notTold.titleMine", { customer: inside })
      : t("jobs.panel.notTold.title", { customer: atStart, tech }),
    line: t("jobs.panel.notTold.line", { customer: atStart }),
    text: phone
      ? {
          href: smsUrl(phone, message),
          name: isMine
            ? t("jobs.panel.notTold.textNameMine", { customer: inside })
            : t("jobs.panel.notTold.textName", { customer: inside, tech }),
        }
      : null,
    call: phone
      ? { href: callUrl(phone), name: t("jobs.panel.notTold.callName", { customer: inside }) }
      : null,
  };
}
