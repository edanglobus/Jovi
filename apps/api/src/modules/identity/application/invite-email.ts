// The invite email (B477, B940, design/v4/servlex-look/20-emails.webp): fixed words with the business
// and the invited first name. Never who invited or the percent (#539).
import { INVITE_DAYS, legalUrls, PRODUCT_NAME } from "@jovi/shared";
import {
  emailButton,
  emailLine,
  emailNote,
  emailPage,
  emailTitle,
} from "../../../platform/email-html";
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

export function inviteEmail(facts: Facts) {
  const { link } = facts;
  const businessName = noLinks(facts.businessName);
  const invitedName = noLinks(facts.invitedName);
  const hello = `Hi ${wordsOf(invitedName)[0] ?? ""},`;
  const wants = `${businessName} wants to send you jobs.`;
  const ask =
    "You say yes to the ones you want. Your jobs, addresses and pay are together in one app.";
  const limits = `The link works once, for ${INVITE_DAYS} days. Not expecting this? You can ignore it.`;
  const sentBy = `Sent by ${PRODUCT_NAME} for ${businessName}`;
  const legal = legalUrls(facts.webAddress);
  const legalLink = (url: string, words: string) =>
    `<a href="${escapeHtml(url)}" style="color:inherit">${words}</a>`;
  return {
    senderName: businessName,
    subject: `${businessName} wants you on the team`,
    text: [
      hello,
      wants,
      ask,
      `Join the team: ${link}`,
      limits,
      sentBy,
      ...(legal ? [`Terms: ${legal.terms}\nPrivacy: ${legal.privacy}`] : []),
    ].join("\n\n"),
    html: emailPage({
      from: { name: businessName },
      body: [
        emailLine(hello),
        emailTitle(wants),
        emailLine(ask),
        emailButton("Join the team", link),
        emailNote(limits),
      ].join(""),
      footer: [
        escapeHtml(sentBy),
        ...(legal
          ? [`${legalLink(legal.terms, "Terms")} · ${legalLink(legal.privacy, "Privacy")}`]
          : []),
      ].join("<br>"),
    }),
  };
}
