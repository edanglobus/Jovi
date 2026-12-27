// The one frame of every email the API sends: who it is from, a heading, short lines, one button, and
// the small print under the card. Mail apps read only inline styles and tables; the colors are those
// of packages/tokens. Every word given here is plain text and is escaped, unless its name says html.
// Spec: agent-os/specs/2026-12-27-2359-joining-and-customer-mail
import { initialsOf } from "@jovi/shared";
import { escapeHtml } from "./html";

const ink = "#0E1B2B";
const words = "#3B4350";
const quiet = "#5A6270";
const line = "#E6E3DC";
const ground = "#F7F6F3";
const font = "Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";

export interface EmailSender {
  name: string;
  /** The logo's link; null: the initials. */
  logoUrl?: string | null;
}

const mark = ({ name, logoUrl }: EmailSender) =>
  logoUrl
    ? `<td width="48"><img src="${escapeHtml(logoUrl)}" alt="" width="48" height="48" style="display:block;border-radius:8px"></td>`
    : `<td width="40" height="40" align="center" style="background:${ink};border-radius:8px;color:#ffffff;font-size:14px;font-weight:600">${escapeHtml(initialsOf(name))}</td>`;

const heading = (text: string) =>
  `<h1 style="margin:0 0 8px;font-size:22px;line-height:30px;font-weight:600;color:${ink}">${escapeHtml(text)}</h1>`;

/** One line of the letter. */
export const emailLine = (text: string) =>
  `<p style="margin:0 0 12px;font-size:16px;line-height:24px;color:${words}">${escapeHtml(text)}</p>`;

/** A line that matters less: how long a link works, what to do when it wasn't you. */
export const emailNote = (text: string) =>
  `<p style="margin:16px 0 0;font-size:14px;line-height:20px;color:${quiet}">${escapeHtml(text)}</p>`;

/** The one thing to press. */
export const emailButton = (label: string, href: string) =>
  `<p style="margin:20px 0 0"><a href="${escapeHtml(href)}" style="display:block;background:${ink};border-radius:999px;padding:14px 16px;text-align:center;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a></p>`;

/** The one number the email is about, with a quiet line over and under it. */
export const emailAmount = (over: string, amount: string, under: string) => {
  const small = (text: string) =>
    `<div style="font-size:14px;color:${quiet}">${escapeHtml(text)}</div>`;
  return `<div style="background:${ground};border-radius:12px;padding:16px;margin:16px 0">${small(over)}<div style="font-size:32px;line-height:40px;font-weight:700;color:${ink}">${escapeHtml(amount)}</div>${small(under)}</div>`;
};

/** A code to type, alone in its element so a phone can offer it and a person can copy it. */
export const emailCode = (code: string) =>
  `<p style="margin:16px 0;font-size:32px;line-height:40px;font-weight:700;letter-spacing:6px;color:${ink}">${escapeHtml(code)}</p>`;

/** The email. `body` and `footer` are html made here or by the caller; `picture` stands over it all. */
export const emailPage = ({
  from,
  title,
  body,
  footer,
  picture = "",
}: {
  from: EmailSender;
  title: string;
  body: string;
  footer: string;
  picture?: string;
}) =>
  [
    `<div style="background:${ground};padding:24px 12px;font-family:${font}">`,
    `<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid ${line};border-radius:16px;overflow:hidden">`,
    picture,
    `<div style="padding:24px">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>${mark(from)}`,
    `<td style="padding-left:12px;font-size:16px;font-weight:600;color:${ink}">${escapeHtml(from.name)}</td></tr></table>`,
    heading(title),
    body,
    "</div></div>",
    `<div style="max-width:456px;margin:16px auto 0;font-size:12px;line-height:18px;color:${quiet}">${footer}</div>`,
    "</div>",
  ].join("");
