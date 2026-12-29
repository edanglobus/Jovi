// The footer of every customer email: how to ask, who sent it and from where, why, whose Privacy Policy, and the
// Unsubscribe link last (B125, B325).
import { PRODUCT_NAME, usPhoneText } from "@jovi/shared";
import { escapeHtml } from "../../../platform/html";
import type { PostalAddress } from "./ports";

/** Postal lines: street[, unit], "city, region postal", country. */
const addressLines = (address: PostalAddress) => [
  address.unit ? `${address.street}, ${address.unit}` : address.street,
  `${address.city}, ${address.region} ${address.postal_code}`,
  address.country,
];

const why = (name: string) => `You get this email because you gave your email to ${name}.`;

/** Says whose Privacy Policy the link beside it opens. */
const sentWith = (name: string) => `Sent with ${PRODUCT_NAME} for ${name}.`;

/** How to ask, only by what the customer can use; null: nothing. */
export function questionsLine(phone: string | null, canReply: boolean) {
  const number = phone && usPhoneText(phone);
  if (canReply) return `Questions? Reply to this email${number ? ` or call ${number}` : ""}.`;
  return number ? `Questions? Call ${number}.` : null;
}

interface FooterLinks {
  unsubscribe: string;
  /** Null: the pages are not live or there is no public address. */
  privacy: string | null;
}

export function textFooter(
  name: string,
  address: PostalAddress,
  { unsubscribe, privacy }: FooterLinks,
) {
  return [
    "--",
    name,
    ...addressLines(address),
    why(name),
    ...(privacy ? [sentWith(name), `Privacy: ${privacy}`] : []),
    `Unsubscribe: ${unsubscribe}`,
  ].join("\n");
}

export function htmlFooter(
  name: string,
  address: PostalAddress,
  { unsubscribe, privacy }: FooterLinks,
  questions: string | null,
) {
  const lines = [name, ...addressLines(address)].map(escapeHtml).join("<br>");
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:inherit">${label}</a>`;
  const legal = privacy ? `${escapeHtml(sentWith(name))}<br>${link(privacy, "Privacy")} · ` : "";
  const ask = questions ? `<p style="margin:0 0 12px">${escapeHtml(questions)}</p>` : "";
  return `${ask}<p style="margin:0 0 12px">${lines}</p><p style="margin:0">${escapeHtml(why(name))}<br>${legal}${link(unsubscribe, "Unsubscribe")}</p>`;
}
