// The invite email (B477, design/v4/invite-tech/email-invite.png): fixed words with the business
// and the invited first name. Never who invited or the percent (#539).
import { INVITE_DAYS, legalUrls, PRODUCT_NAME } from "@jovi/shared";
import { escapeHtml } from "../../../platform/html";

interface Facts {
  businessName: string;
  invitedName: string;
  link: string;
  /** The public web address; null: no Terms and Privacy links. */
  webAddress: string | null;
}

/**
 * The names are free text in an email from our own domain, so nothing in them may turn into a
 * link: "locks.com/pay" is written "locks com pay".
 */
const noLinks = (name: string) => name.replace(/[.:/\\@]+(?=\S)/g, " ").trim();

const wordsOf = (name: string) => name.trim().split(/\s+/);

/** "Bright Home Services" is "BH". */
const initialsOf = (name: string) =>
  wordsOf(name)
    .slice(0, 2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toUpperCase();

export function inviteEmail(facts: Facts) {
  const { link } = facts;
  const businessName = noLinks(facts.businessName);
  const invitedName = noLinks(facts.invitedName);
  const hello = `Hi ${wordsOf(invitedName)[0] ?? ""},`;
  const ask = `You're invited as a tech at ${businessName}. Join to get your jobs, addresses and pay in one app.`;
  const limits = `The link works once, for ${INVITE_DAYS} days. Not expecting this? You can ignore it.`;
  const sentBy = `Sent by ${PRODUCT_NAME} for ${businessName}`;
  const legal = legalUrls(facts.webAddress);
  const small = (html: string) =>
    `<p style="margin:16px 0 0;text-align:center;font-size:12px;color:#6b7280">${html}</p>`;
  const legalLink = (url: string, words: string) =>
    `<a href="${escapeHtml(url)}" style="color:#6b7280">${words}</a>`;
  const paragraph = (text: string, style = "") =>
    `<p style="margin:0 0 20px;font-size:16px;line-height:23px;color:#374151;${style}">${escapeHtml(text)}</p>`;
  return {
    senderName: businessName,
    subject: `Join ${businessName} on ${PRODUCT_NAME}`,
    text: [
      hello,
      ask,
      `Join the team: ${link}`,
      limits,
      sentBy,
      ...(legal ? [`Terms: ${legal.terms}\nPrivacy: ${legal.privacy}`] : []),
    ].join("\n\n"),
    html: [
      `<div style="background:#f7f6f2;padding:32px 16px;font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif">`,
      `<div style="max-width:470px;margin:0 auto;background:#ffffff;border:1px solid #e5e3dc;border-radius:16px;padding:32px">`,
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>`,
      `<td width="36" height="36" align="center" style="background:#0f1b2d;border-radius:8px;color:#ffffff;font-size:13px;font-weight:600">${escapeHtml(initialsOf(businessName))}</td>`,
      `<td style="padding-left:10px;font-size:16px;font-weight:600;color:#0f1b2d">${escapeHtml(businessName)}</td>`,
      `</tr></table>`,
      paragraph(hello, "color:#0f1b2d;"),
      paragraph(ask),
      `<p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:block;border:1px solid #0f1b2d;border-radius:24px;padding:13px 16px;text-align:center;font-size:16px;font-weight:600;color:#0f1b2d;text-decoration:none">Join the team</a></p>`,
      paragraph(limits, "margin:0;font-size:14px;line-height:20px;"),
      `</div>`,
      small(escapeHtml(sentBy)),
      ...(legal
        ? [small(`${legalLink(legal.terms, "Terms")} · ${legalLink(legal.privacy, "Privacy")}`)]
        : []),
      `</div>`,
    ].join(""),
  };
}
