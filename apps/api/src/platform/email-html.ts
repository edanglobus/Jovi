// The one frame of every email the API sends: who it is from, a heading, short lines, one button, and
// the small print under a line. Mail apps read only inline styles and tables; the colors are
// those of customer-look.ts. Every word given here is plain text and is escaped, unless its name says html.
// Specs: agent-os/specs/2026-12-27-2359-joining-and-customer-mail,
// agent-os/specs/2026-12-28-1400-servlex-look (B940)
import { initialsOf } from "@jovi/shared";
import { look } from "./customer-look";
import { escapeHtml } from "./html";

const { ink, words, quiet, line } = look;
const font = "Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";

export interface EmailSender {
  name: string;
  /** The logo's link; null: the initials. */
  logoUrl?: string | null;
}

const mark = ({ name, logoUrl }: EmailSender) =>
  logoUrl
    ? `<td width="48"><img src="${escapeHtml(logoUrl)}" alt="" width="48" height="48" style="display:block;border-radius:10px"></td>`
    : `<td width="40" height="40" align="center" style="background:${ink};border-radius:10px;color:#ffffff;font-size:14px;font-weight:600">${escapeHtml(initialsOf(name))}</td>`;

/** The heading. `emailPage` puts one on top; use this when a line stands before it. */
export const emailTitle = (text: string) =>
  `<h1 style="margin:0 0 8px;font-size:22px;line-height:28px;font-weight:700;letter-spacing:-0.4px;color:${ink}">${escapeHtml(text)}</h1>`;

/** One line of the letter. */
export const emailLine = (text: string) =>
  `<p style="margin:0 0 12px;font-size:16px;line-height:24px;color:${words}">${escapeHtml(text)}</p>`;

/** A line that matters less: how long a link works, what to do when it wasn't you. */
export const emailNote = (text: string) =>
  `<p style="margin:16px 0 0;font-size:14px;line-height:20px;color:${quiet}">${escapeHtml(text)}</p>`;

/** The one thing to press. */
export const emailButton = (label: string, href: string) =>
  `<p style="margin:20px 0 0"><a href="${escapeHtml(href)}" style="display:block;background:${ink};border-radius:999px;padding:13px 16px;text-align:center;font-size:16px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a></p>`;

/** The one number the email is about, with a quiet line under it. */
export const emailAmount = (amount: string, under: string) =>
  `<div style="margin:12px 0 16px"><div style="font-size:36px;line-height:44px;font-weight:700;letter-spacing:-1px;color:${ink}">${escapeHtml(amount)}</div><div style="font-size:14px;line-height:20px;color:${quiet}">${escapeHtml(under)}</div></div>`;

/** What the amount is made of: words on one side, money on the other, the last one bold. */
export const emailRows = (rows: readonly { label: string; value: string }[]) => {
  const cell = (text: string, isLast: boolean, isValue: boolean) =>
    `<td${isValue ? ` align="right"` : ""} style="padding:9px 0;border-top:1px solid ${line};font-size:14px;line-height:20px;color:${ink};${isLast ? "font-weight:700" : "font-weight:400"}">${escapeHtml(text)}</td>`;
  const body = rows.map(({ label, value }, index) => {
    const isLast = index === rows.length - 1;
    return `<tr>${cell(label, isLast, false)}${cell(value, isLast, true)}</tr>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${body.join("")}</table>`;
};

/** A code to type, alone in its element so a phone can offer it and a person can copy it. */
export const emailCode = (code: string) =>
  `<p style="margin:16px 0;font-size:32px;line-height:40px;font-weight:700;letter-spacing:6px;color:${ink}">${escapeHtml(code)}</p>`;

/** The email. `body` and `footer` are html made here or by the caller. */
export const emailPage = ({
  from,
  title,
  body,
  footer,
}: {
  from: EmailSender;
  /** The heading; none when the first line says it all. */
  title?: string | undefined;
  body: string;
  footer: string;
}) =>
  [
    `<div style="background:#ffffff;padding:24px 12px;font-family:${font}">`,
    `<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid ${line};border-radius:18px">`,
    `<div style="padding:20px">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px"><tr>${mark(from)}`,
    `<td style="padding-left:10px;font-size:16px;font-weight:600;color:${ink}">${escapeHtml(from.name)}</td></tr></table>`,
    title === undefined ? "" : emailTitle(title),
    body,
    `<div style="margin-top:20px;padding-top:14px;border-top:1px solid ${line};font-size:13px;line-height:19px;color:${quiet}">${footer}</div>`,
    "</div></div></div>",
  ].join("");
