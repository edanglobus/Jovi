// What every page behind a job's link shares: icons, style, header and the page around them (B654).
// Layout from design/v4/job-by-link.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, "Pages")
import { PRODUCT_NAME } from "@jovi/shared";
import { look } from "../../../../platform/customer-look";
import { escapeHtml } from "../../../../platform/html";
import { businessHeader, htmlPage, type PageStatus } from "../../../../platform/http";
import { startOf } from "../../application/link-message";
import type { LinkPageView } from "../../application/ports";

export type Business = NonNullable<LinkPageView["business"]>;
export type Facts = NonNullable<LinkPageView["facts"]>;

export interface Shown extends LinkPageView {
  logoUrl: string | null;
}

// The icons of the pictures (lucide), and the mark of apps/web/public/app-mark.svg.
const icon = (shapes: string) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
export const icons = {
  phone: icon(
    '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  ),
  place: icon(
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  ),
  wallet: icon(
    '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  ),
  check: icon('<path d="M20 6 9 17l-5-5"/>'),
  personCheck: icon(
    '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  ),
  clock: icon('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  smartphone: icon(
    '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
  ),
  back: icon(
    '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
  ),
  directions: icon(
    '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/>',
  ),
  message: icon(
    '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/>',
  ),
  briefcase: icon(
    '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  ),
  percent: icon(
    '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  ),
  circleCheck: icon('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'),
  arrowRight: icon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  hand: icon(
    '<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  ),
  chevronLeft: icon('<path d="m15 18-6-6 6-6"/>'),
};
const productMark =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="9" fill="url(#a)"/><rect width="36" height="36" rx="9" fill="url(#b)"/><path d="M18.6 9.6H15.4a4.2 4.2 0 0 0 0 8.4h5.2a4.2 4.2 0 0 1 0 8.4h-9.2" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="9.6" r="2.6" fill="#fff"/><defs><linearGradient id="a" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#4A74FF"/><stop offset=".55" stop-color="#2F5BEA"/><stop offset="1" stop-color="#1A36B8"/></linearGradient><radialGradient id="b" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(25.2 0 0 25.2 10.8 4.32)"><stop stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs></svg>';

/** "Call X", or "Ask X" when there is no phone to call. */
export const reach = ({ phone }: Business) => (phone ? "Call" : "Ask");

const text = {
  tab: (name: string) => `A job from ${name}`,
  call: "Call",
  now: "Now",
  day: { today: "Today", tomorrow: "Tomorrow" },
  sentWith: "Sent with",
  keep: (percent: number) => `You keep ${percent}%`,
  plusParts: "Plus the parts you pay for",
};

export interface Message {
  status: PageStatus;
  icon: string;
  title: string;
  line?: string;
  /** "Sent with Servlex" stands only where the pictures have it: never when a job just ended badly. */
  isSigned?: boolean;
}

// Colors from packages/tokens. What people typed may be one long word: it wraps, never widens.
const style = [
  "*{box-sizing:border-box}",
  `body{color:${look.ink};background:${look.ground};overflow-wrap:anywhere;margin:0 auto;padding:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}`,
  "main{flex:1;padding:1rem;display:grid;gap:.75rem;align-content:start}main>*{min-width:0}",
  `h1,p{margin:0}h1{font-size:1.5rem;line-height:1.2;font-weight:600;letter-spacing:-.01em}.muted{color:${look.quiet}}svg{flex:none}`,
  ".biz{padding:0}.biz>div:nth-child(2){flex:1;min-width:0}.badge,.logo{width:2.25rem;height:2.25rem;border-radius:.5rem;flex:none}",
  `.badge{background:${look.ink};font-size:.8125rem}.name{font-size:1rem}.biz .muted{font-size:.875rem}`,
  `.call{display:flex;align-items:center;gap:.5rem;flex:none;min-height:2.75rem;padding:0 .875rem;border:1px solid ${look.line};border-radius:999px;background:#fff;color:${look.words};font-weight:500;text-decoration:none}`,
  ".call svg{width:1rem;height:1rem}",
  `.card{border:1px solid ${look.line};border-radius:1.25rem;margin:0;padding:1.25rem;overflow:hidden}`,
  `.offer{padding:0;border-color:#CADCFF}.top{background:#E4EDFF;padding:1.25rem}.top p{color:${look.words}}`,
  `.top h1{font-size:2.125rem;line-height:1.15;letter-spacing:-.02em;margin:.25rem 0 .5rem}.top b{font-size:1.125rem;font-weight:600;color:${look.ink}}`,
  `.facts{margin:0 1.25rem;border-top:2px dashed #CADCFF}.fact{display:flex;align-items:center;gap:.75rem;padding:.875rem 0}.fact+.fact{border-top:1px solid ${look.line}}`,
  ".fact>div{min-width:0}.fact b{display:block;font-size:1.0625rem;font-weight:500}.fact .muted{font-size:.9375rem}.keep b{color:#0B7A55}",
  ".dot{display:flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border-radius:50%;flex:none;background:#EFF4FF;color:#155EEF}",
  `.say .dot{background:${look.ground};color:${look.words};margin-bottom:.875rem}.say p{margin-top:.5rem;line-height:1.45}`,
  "label{display:block;font-size:1.0625rem;font-weight:600}.ask .muted{font-size:.875rem;margin-top:.125rem}.ask h1{margin-bottom:1rem}",
  `input{display:block;width:100%;height:3.375rem;margin-top:.75rem;padding:0 1rem;font:inherit;font-size:1.625rem;font-weight:600;letter-spacing:.14em;color:${look.ink};background:#fff;border:2px solid #6F7682;border-radius:.75rem;scroll-margin:6rem 0 13rem}`,
  "input:focus{outline:0;border-color:#155EEF;box-shadow:0 0 0 3px #155EEF3D}input[aria-invalid]{border-color:#B42318}",
  ".error{color:#B42318;margin-top:.625rem;font-size:.9375rem}",
  `.note{text-align:center;color:${look.quiet};font-size:.875rem;padding:.25rem 0}.note span{display:inline-flex;align-items:center;gap:.375rem;margin:0 .5rem}.note svg{width:1rem;height:1rem}`,
  `.bar{position:sticky;bottom:0;background:#fff;border-top:1px solid ${look.line};padding:.75rem 1rem max(.75rem,env(safe-area-inset-bottom))}`,
  "button,a.main{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;min-height:3.25rem;margin:0;font:inherit;font-size:1.0625rem;font-weight:600;color:#fff;background:#155EEF;border:0;border-radius:999px;text-decoration:none;cursor:pointer}",
  `button.quiet{min-height:2.75rem;margin-top:.25rem;font-size:1rem;font-weight:500;color:${look.words};background:none}`,
  ".back{display:inline-flex;align-items:center;gap:.25rem;justify-self:start;min-height:2.75rem;margin:-.25rem 0;color:#155EEF;font-size:1.0625rem;text-decoration:none}",
  ".why{padding:0 .25rem}.why h1{margin-bottom:.375rem}.why p{line-height:1.4}",
  `button:focus-visible,a:focus-visible{outline:3px solid ${look.ink};outline-offset:2px}`,
  `footer{display:flex;align-items:center;justify-content:center;gap:.4rem;margin:0;font-size:.8125rem;color:${look.quiet}}footer b{color:${look.words};font-weight:600}`,
].join("");

const page = (business: Business | null, title: string, body: string, extraStyle = "") =>
  htmlPage(business ? text.tab(business.name) : title, body, style + extraStyle);

const header = (business: Business, logoUrl: string | null) =>
  businessHeader(
    business,
    logoUrl,
    business.phone
      ? `<a class="call" href="tel:${escapeHtml(business.phone)}">${icons.phone}${text.call}</a>`
      : "",
  );

export const p = (words: string, kind: string) => `<p class="${kind}">${escapeHtml(words)}</p>`;

/** The line above a title that goes back. */
export const backLink = (href: string, words: string) =>
  `<a class="back" href="${href}">${icons.chevronLeft}${words}</a>`;

export const signature = `<footer>${productMark}<span>${text.sentWith} <b>${PRODUCT_NAME}</b></span></footer>`;

export interface Head {
  business: Business;
  logoUrl: string | null;
}

/** The business on top, `parts` under it, and the buttons in a bar that stays in reach. */
export const barPage = (
  { business, logoUrl }: Head,
  parts: string[],
  buttons: string,
  extraStyle = "",
) =>
  page(
    business,
    "",
    `<main>${header(business, logoUrl)}${parts.join("")}</main>${buttons ? `<div class="bar">${buttons}</div>` : ""}`,
    extraStyle,
  );

export const sayCard = (mark: string, title: string, line?: string) =>
  `<div class="card say"><div class="dot">${mark}</div><h1>${escapeHtml(title)}</h1>${line ? p(line, "muted") : ""}</div>`;

export const messageHtml = ({ icon: mark, title, line, isSigned }: Message, shown?: Head) =>
  page(
    shown?.business ?? null,
    title,
    [
      "<main>",
      shown ? header(shown.business, shown.logoUrl) : "",
      sayCard(mark, title, line),
      isSigned ? signature : "",
      "</main>",
    ].join(""),
  );

export function timeText(facts: Facts, now: Date) {
  const start = startOf(facts, now);
  if (!start) return text.now;
  return `${start.near ? text.day[start.near] : start.date}, ${start.time}`;
}

export const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

/** "about 1 hr 30 min". */
function lengthText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return ["about", hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(" ");
}

const fact = (mark: string, title: string, line: string | null, kind = "") =>
  `<div class="fact ${kind}"><div class="dot">${mark}</div><div><b>${escapeHtml(title)}</b>${line ? `<span class="muted">${escapeHtml(line)}</span>` : ""}</div></div>`;

/** "Austin, 78702"; empty when the address was typed by hand. */
export const areaText = ({ city, postalCode }: Facts) =>
  [city, postalCode].filter(Boolean).join(", ");

/** What the job is before anybody has it. `addressLater` says when the full address comes. */
export function offerCard(facts: Facts, now: Date, ask: string, addressLater: string) {
  const area = areaText(facts);
  return [
    `<div class="card offer"><div class="top">${p(ask, "small")}`,
    `<h1>${escapeHtml(facts.jobType)}</h1>`,
    `<p><b>${escapeHtml(timeText(facts, now))}</b>${facts.saidMinutes === null ? "" : ` · ${lengthText(facts.saidMinutes)}`}</p></div>`,
    '<div class="facts">',
    area ? fact(icons.place, area, addressLater) : fact(icons.place, addressLater, null),
    fact(icons.wallet, text.keep(facts.techPercent), text.plusParts, "keep"),
    "</div></div>",
  ].join("");
}
