// Words, layout and style of the page behind a job's link (B654). No script, no template engine.
// Layout from design/v4/job-by-link (page-1, 2, 8 to 11); words not in a picture are ours.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md ("Pages")
import { PRODUCT_NAME } from "@jovi/shared";
import { escapeHtml } from "../../../../platform/html";
import { businessHeader, htmlPage, type PageStatus } from "../../../../platform/http";
import { startOf } from "../../application/link-message";
import type { LinkPageState, LinkPageView } from "../../application/ports";

type Business = NonNullable<LinkPageView["business"]>;
type Facts = NonNullable<LinkPageView["facts"]>;

// The icons of the pictures (lucide), and the mark of apps/web/public/app-mark.svg.
const icon = (shapes: string) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
const icons = {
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
};
const productMark =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="9" fill="url(#a)"/><rect width="36" height="36" rx="9" fill="url(#b)"/><path d="M18.6 9.6H15.4a4.2 4.2 0 0 0 0 8.4h5.2a4.2 4.2 0 0 1 0 8.4h-9.2" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25" cy="9.6" r="2.6" fill="#fff"/><defs><linearGradient id="a" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#4A74FF"/><stop offset=".55" stop-color="#2F5BEA"/><stop offset="1" stop-color="#1A36B8"/></linearGradient><radialGradient id="b" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(25.2 0 0 25.2 10.8 4.32)"><stop stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs></svg>';

/** "Call X", or "Ask X" when there is no phone to call. */
const reach = ({ phone }: Business) => (phone ? "Call" : "Ask");

// Every word the page shows (English, US pilot).
const text = {
  tab: (name: string) => `A job from ${name}`,
  call: "Call",
  offer: (name: string | null) => `${name ? `Hi ${name}` : "Hi"}, can you take this job?`,
  yours: (name: string | null) => (name ? `It’s yours, ${name}` : "It’s yours"),
  now: "Now",
  day: { today: "Today", tomorrow: "Tomorrow" },
  addressLater: "Full address after you accept",
  addressFrom: (b: Business) => `${reach(b)} ${b.name} for the address.`,
  keep: (percent: number) => `You keep ${percent}%`,
  plusParts: "Plus the parts you pay for",
  comeBack: "Come back from the same link, on this phone.",
  digits: "Last 4 digits of your phone",
  digitsWhy: {
    take: "So nobody else can take your job.",
    open: "So nobody else can open your job.",
  },
  notFour: "Type the 4 numbers.",
  wrong: (left: number) =>
    `Not the number this was sent to. ${left} ${left === 1 ? "try" : "tries"} left.`,
  newNumber: (b: Business) => `New phone number? ${reach(b)} ${b.name}.`,
  noApp: "No app",
  noSignUp: "No sign-up",
  accept: "Accept job",
  decline: "Not this time",
  openTitle: "Open your job",
  open: "Open job",
  sentWith: "Sent with",
};

interface Message {
  status: PageStatus;
  icon: string;
  title: string;
  line?: string;
  /** "Sent with Servlex" stands only where the pictures have it: never when a job just ended badly. */
  isSigned?: boolean;
}

const linkEnded = (line?: string): Message => ({
  status: 410,
  icon: icons.clock,
  title: "This link has ended",
  isSigned: true,
  ...(line ? { line } : {}),
});

type Over = Exclude<LinkPageState, "waiting" | "new_browser" | "taken" | "ended" | "not_found">;
const over: Record<Over, (b: Business, wasTaken: boolean) => Message> = {
  done: () => ({ status: 200, icon: icons.check, title: "This job is closed" }),
  other_browser: (b) => ({
    status: 403,
    icon: icons.smartphone,
    title: "This job is open somewhere else",
    line: `To keep the customer’s details private, it opens only in the phone and browser that accepted it. Need it here? Ask ${b.name} for a new link.`,
  }),
  someone_else: (b) => ({
    status: 409,
    icon: icons.personCheck,
    title: "Someone else took this job",
    line: `Thanks for looking. ${b.name} can send you the next one.`,
    isSigned: true,
  }),
  ran_out: (b) => linkEnded(`The job started or was canceled. Still free? ${reach(b)} ${b.name}.`),
  canceled: (b, wasTaken) =>
    wasTaken
      ? {
          status: 410,
          icon: icons.back,
          title: "This job was canceled",
          line: `Don’t go to the customer. Questions? ${reach(b)} ${b.name}.`,
        }
      : over.ran_out(b, wasTaken),
  stopped: (b) => linkEnded(`${b.name} stopped it. Questions? ${reach(b)} them.`),
  replaced: (b) => linkEnded(`There is a newer one. Open the last message from ${b.name}.`),
  wrong_digits: (b) => linkEnded(`Too many wrong numbers. ${reach(b)} ${b.name} for a new link.`),
  said_no: (b) => ({
    status: 410,
    icon: icons.check,
    title: "You said no to this job",
    line: `Changed your mind? ${reach(b)} ${b.name}.`,
    isSigned: true,
  }),
  taken_back: (b) => ({
    status: 410,
    icon: icons.back,
    title: "This job is not yours any more",
    line: `${b.name} took it back. Don’t go to the customer. Questions? ${reach(b)} them.`,
  }),
  given_back: (b) => ({
    status: 410,
    icon: icons.back,
    title: "You gave this job back",
    line: `Questions? ${reach(b)} ${b.name}.`,
    isSigned: true,
  }),
};

/** Pages that are about the press or the link, not about the job. */
export const plain = {
  badLink: {
    status: 404,
    icon: icons.clock,
    title: "This link does not work",
    line: "Open the link from the last message.",
  },
  otherWebsite: {
    status: 403,
    icon: icons.smartphone,
    title: "Open the link from the message",
    line: "This press came from another website. Nothing changed.",
  },
  noCookie: {
    status: 403,
    icon: icons.smartphone,
    title: "Open this link in Safari or Chrome",
    line: "This browser can’t keep the job for you. Copy the link from the message and open it there. Nothing changed.",
  },
  tooBig: {
    status: 413,
    icon: icons.clock,
    title: "This request is too large",
    line: "Nothing changed. Open the link from the message again.",
  },
  down: {
    status: 503,
    icon: icons.clock,
    title: "Try again in a minute",
    line: "We could not reach this job right now. Nothing changed.",
  },
  // The connection can be lost after the answer was saved.
  downOnPress: {
    status: 503,
    icon: icons.clock,
    title: "Try again in a minute",
    line: "Open the link again to see if your answer was saved.",
  },
} satisfies Record<string, Message>;

// Colors from packages/tokens. What people typed may be one long word: it wraps, never widens.
const style = [
  "*{box-sizing:border-box}",
  "body{color:#0E1B2B;background:#F7F6F3;overflow-wrap:anywhere;margin:0 auto;padding:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}",
  "main{flex:1;padding:1rem;display:grid;gap:.75rem;align-content:start}main>*{min-width:0}",
  "h1,p{margin:0}h1{font-size:1.5rem;line-height:1.2;font-weight:600;letter-spacing:-.01em}.muted{color:#5A6270}svg{flex:none}",
  ".biz>div:nth-child(2){flex:1;min-width:0}.badge,.logo{width:2.25rem;height:2.25rem;border-radius:.5rem;flex:none}",
  ".badge{background:#0E1B2B;font-size:.8125rem}.name{font-size:1rem}.biz .muted{font-size:.875rem}",
  ".call{display:flex;align-items:center;gap:.5rem;flex:none;min-height:2.75rem;padding:0 .875rem;border:1px solid #D6D2C9;border-radius:999px;background:#fff;color:#3B4350;font-weight:500;text-decoration:none}",
  ".call svg{width:1rem;height:1rem}",
  ".card{border-color:#E6E3DC;border-radius:1.25rem;padding:1.25rem;overflow:hidden}",
  ".offer{padding:0;border-color:#CADCFF}.top{background:#E4EDFF;padding:1.25rem}.top p{color:#3B4350}",
  ".top h1{font-size:2.125rem;line-height:1.15;letter-spacing:-.02em;margin:.25rem 0 .5rem}.top b{font-size:1.125rem;font-weight:600;color:#0E1B2B}",
  ".facts{margin:0 1.25rem;border-top:2px dashed #CADCFF}.fact{display:flex;align-items:center;gap:.75rem;padding:.875rem 0}.fact+.fact{border-top:1px solid #E6E3DC}",
  ".fact>div{min-width:0}.fact b{display:block;font-size:1.0625rem;font-weight:500}.fact .muted{font-size:.9375rem}.keep b{color:#0B7A55}",
  ".dot{display:flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border-radius:50%;flex:none;background:#EFF4FF;color:#155EEF}",
  ".say .dot{background:#F1EFEA;color:#3B4350;margin-bottom:.875rem}.say p{margin-top:.5rem;line-height:1.45}",
  "label{display:block;font-size:1.0625rem;font-weight:600}.ask .muted{font-size:.875rem;margin-top:.125rem}.ask h1{margin-bottom:1rem}",
  "input{display:block;width:100%;height:3.375rem;margin-top:.75rem;padding:0 1rem;font:inherit;font-size:1.625rem;font-weight:600;letter-spacing:.14em;color:#0E1B2B;background:#fff;border:2px solid #6F7682;border-radius:.75rem;scroll-margin:6rem 0 13rem}",
  "input:focus{outline:0;border-color:#155EEF;box-shadow:0 0 0 3px #155EEF3D}input[aria-invalid]{border-color:#B42318}",
  ".error{color:#B42318;margin-top:.625rem;font-size:.9375rem}",
  ".note{text-align:center;color:#5A6270;font-size:.875rem;padding:.25rem 0}.note span{display:inline-flex;align-items:center;gap:.375rem;margin:0 .5rem}.note svg{width:1rem;height:1rem}",
  ".bar{position:sticky;bottom:0;background:#fff;border-top:1px solid #E6E3DC;padding:.75rem 1rem max(.75rem,env(safe-area-inset-bottom))}",
  "button{display:flex;align-items:center;justify-content:center;gap:.5rem;width:100%;min-height:3.25rem;font:inherit;font-size:1.0625rem;font-weight:600;color:#fff;background:#155EEF;border:0;border-radius:999px;cursor:pointer}",
  "button.quiet{min-height:2.75rem;margin-top:.25rem;font-size:1rem;font-weight:500;color:#3B4350;background:none}",
  "button:focus-visible,.call:focus-visible{outline:3px solid #0E1B2B;outline-offset:2px}",
  "footer{display:flex;align-items:center;justify-content:center;gap:.4rem;margin:0;font-size:.8125rem;color:#5A6270}footer b{color:#3B4350;font-weight:600}",
].join("");

const page = (business: Business | null, title: string, body: string) =>
  htmlPage(business ? text.tab(business.name) : title, body, style);

const header = (business: Business, logoUrl: string | null) =>
  businessHeader(
    business,
    logoUrl,
    business.phone
      ? `<a class="call" href="tel:${escapeHtml(business.phone)}">${icons.phone}${text.call}</a>`
      : "",
  );

const p = (words: string, kind: string) => `<p class="${kind}">${escapeHtml(words)}</p>`;

export const messageHtml = (
  { icon: mark, title, line, isSigned }: Message,
  shown?: { business: Business; logoUrl: string | null },
) =>
  page(
    shown?.business ?? null,
    title,
    [
      "<main>",
      shown ? header(shown.business, shown.logoUrl) : "",
      `<div class="card say"><div class="dot">${mark}</div><h1>${escapeHtml(title)}</h1>${line ? p(line, "muted") : ""}</div>`,
      isSigned
        ? `<footer>${productMark}<span>${text.sentWith} <b>${PRODUCT_NAME}</b></span></footer>`
        : "",
      "</main>",
    ].join(""),
  );

/** "about 1 hr 30 min". */
function lengthText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return ["about", hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(" ");
}

function timeText(facts: Facts, now: Date) {
  const start = startOf(facts, now);
  if (!start) return text.now;
  return `${start.near ? text.day[start.near] : start.date}, ${start.time}`;
}

const fact = (mark: string, title: string, line: string | null, kind = "") =>
  `<div class="fact ${kind}"><div class="dot">${mark}</div><div><b>${escapeHtml(title)}</b>${line ? `<span class="muted">${escapeHtml(line)}</span>` : ""}</div></div>`;

/** `address` says how they get the full one. No area when it was typed by hand. */
function factsHtml({ city, postalCode, techPercent }: Facts, address: string) {
  const area = [city, postalCode].filter(Boolean).join(", ");
  return [
    '<div class="facts">',
    area ? fact(icons.place, area, address) : fact(icons.place, address, null),
    fact(icons.wallet, text.keep(techPercent), text.plusParts, "keep"),
    "</div>",
  ].join("");
}

function jobCard(
  facts: Facts,
  now: Date,
  words: { small: string; title: string; address: string },
) {
  return [
    `<div class="card offer"><div class="top">${p(words.small, "small")}`,
    `<h1>${escapeHtml(words.title)}</h1>`,
    `<p><b>${escapeHtml(timeText(facts, now))}</b> · ${lengthText(facts.durationMinutes)}</p></div>`,
    factsHtml(facts, words.address),
    "</div>",
  ].join("");
}

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

export interface DigitsForm {
  /** The path of the link; both forms post under it. */
  path: string;
  /** What was typed, only when it is 4 numbers. */
  typed?: string | undefined;
  isNotFour?: boolean;
}

/** After an error the field has the focus: on a small phone it is below the screen, behind the buttons. */
function digitsCard(form: DigitsForm, triesLeft: number | null, heading = "") {
  const error = form.isNotFour ? text.notFour : triesLeft ? text.wrong(triesLeft) : null;
  const typed = form.typed ? ` value="${escapeHtml(form.typed)}"` : "";
  return [
    `<form class="card ask" id="accept" method="post" action="${form.path}/accept">${heading}`,
    `<label for="digits">${text.digits}</label><p class="muted" id="why">${heading ? text.digitsWhy.open : text.digitsWhy.take}</p>`,
    `<input id="digits" name="digits" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required aria-describedby="${error ? "error " : ""}why"${error ? ' aria-invalid="true" autofocus' : ""}${typed}>`,
    error ? `<p class="error" id="error" role="alert">${escapeHtml(error)}</p>` : "",
    "</form>",
  ].join("");
}

const mainButton = (words: string) =>
  `<button type="submit" form="accept">${icons.check}${words}</button>`;

interface Shown extends LinkPageView {
  logoUrl: string | null;
}

/** The page of a state, and its status. `form` is where its buttons post. */
export function linkPageHtml(
  view: Shown,
  form: DigitsForm,
  now: Date,
): { status: PageStatus; html: string } {
  const { state, business, facts, logoUrl, triesLeft } = view;
  const message = (words: Message, shown?: { business: Business; logoUrl: string | null }) => ({
    status: words.status,
    html: messageHtml(words, shown),
  });
  if (state === "not_found") return message(plain.badLink);
  if (state === "ended" || !business) return message(linkEnded());
  if (state !== "waiting" && state !== "new_browser" && state !== "taken") {
    return message(over[state](business, view.wasTaken), { business, logoUrl });
  }

  const asked = form.isNotFour ? 400 : triesLeft === null ? 200 : 422;
  const show = (status: PageStatus, parts: string[], buttons = "") => ({
    status,
    html: page(
      business,
      "",
      `<main>${header(business, logoUrl)}${parts.join("")}</main>${buttons ? `<div class="bar">${buttons}</div>` : ""}`,
    ),
  });
  const underDigits = triesLeft === null ? "" : p(text.newNumber(business), "note");
  if (state === "new_browser" || !facts) {
    const card = digitsCard(form, triesLeft, `<h1>${text.openTitle}</h1>`);
    return show(asked, [card, underDigits], mainButton(text.open));
  }
  if (state === "taken") {
    const words = {
      small: facts.jobType,
      title: text.yours(firstName(facts.name)),
      address: text.addressFrom(business),
    };
    return show(200, [jobCard(facts, now, words), p(text.comeBack, "note")]);
  }
  const words = {
    small: text.offer(firstName(facts.name)),
    title: facts.jobType,
    address: text.addressLater,
  };
  const noApp = `<p class="note"><span>${icons.check}${text.noApp}</span><span>${icons.check}${text.noSignUp}</span></p>`;
  return show(
    asked,
    [jobCard(facts, now, words), digitsCard(form, triesLeft), underDigits || noApp],
    `${mainButton(text.accept)}<form method="post" action="${form.path}/decline"><button type="submit" class="quiet">${text.decline}</button></form>`,
  );
}
