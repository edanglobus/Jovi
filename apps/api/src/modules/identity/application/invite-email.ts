// The invite email (B477, B546, design/v4/bax/email-invite-a-tech.png): fixed words with the business
// and the invited first name. Never who invited or the percent (#539).
import { INVITE_DAYS, legalUrls, MASCOT_NAME, PRODUCT_NAME } from "@jovi/shared";
import { emailButton, emailLine, emailNote, emailPage } from "../../../platform/email-html";
import { escapeHtml } from "../../../platform/html";
import { mascotUrl } from "../../../platform/mascot";

interface Facts {
  businessName: string;
  invitedName: string;
  link: string;
  /** The public web address; null: no Terms and Privacy links, no picture. */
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
  const hello = `${wordsOf(invitedName)[0] ?? ""}, the team is waiting.`;
  const ask = `You're invited as a tech at ${businessName}. Join to get your jobs, addresses and pay in one app.`;
  const limits = `The link works once, for ${INVITE_DAYS} days. Not expecting this? You can ignore it.`;
  const sentBy = `Sent by ${PRODUCT_NAME} for ${businessName}`;
  const fromMascot = `I'm ${MASCOT_NAME}. I do the math so you don't have to.`;
  const picture = mascotUrl(facts.webAddress, "invite");
  const legal = legalUrls(facts.webAddress);
  const legalLink = (url: string, words: string) =>
    `<a href="${escapeHtml(url)}" style="color:inherit">${words}</a>`;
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
    html: emailPage({
      from: { name: businessName },
      title: hello,
      body: [
        emailLine(ask),
        emailButton("Join the team", link),
        emailNote(limits),
        ...(picture ? [emailNote(fromMascot)] : []),
      ].join(""),
      footer: [
        escapeHtml(sentBy),
        ...(legal
          ? [`${legalLink(legal.terms, "Terms")} · ${legalLink(legal.privacy, "Privacy")}`]
          : []),
      ].join("<br>"),
      // Decoration, so no alt: with pictures off the words below say it all.
      ...(picture && {
        picture: `<img src="${escapeHtml(picture)}" alt="" width="480" style="display:block;width:100%;height:auto;border:0">`,
      }),
    }),
  };
}
