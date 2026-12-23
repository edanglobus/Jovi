// The footer of every customer email: who sent it and from where, why, whose Privacy Policy, and the
// Unsubscribe link last (B125, B325).
import { PRODUCT_NAME } from "@jovi/shared";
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
) {
  const lines = [name, ...addressLines(address)].map(escapeHtml).join("<br>");
  const legal = privacy
    ? `${escapeHtml(sentWith(name))}<br><a href="${escapeHtml(privacy)}">Privacy</a> · `
    : "";
  return `<hr><p>${lines}</p><p>${escapeHtml(why(name))}<br>${legal}<a href="${escapeHtml(unsubscribe)}">Unsubscribe</a></p>`;
}
