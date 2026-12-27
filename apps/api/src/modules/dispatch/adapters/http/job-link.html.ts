// Words and layout of the page behind a job's link: the offer, the digits and every state that is over
// (B654). The job itself is in job-link-details.html.ts, its close in job-link-close.html.ts, a link for
// anyone in open-link.html.ts. No script, no template engine.
// Layout from design/v4/job-by-link (page-1, 2, 8 to 11); words not in a picture are ours.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b663.md)
import { escapeHtml } from "../../../../platform/html";
import type { PageStatus } from "../../../../platform/http";
import type { LinkPageState } from "../../application/ports";
import { closedHtml } from "./job-link-close.html";
import { jobDetailsHtml } from "./job-link-details.html";
import {
  type Business,
  barPage,
  type Facts,
  firstName,
  type Head,
  icons,
  type Message,
  messageHtml,
  offerCard,
  p,
  reach,
  type Shown,
} from "./job-link-shell.html";
import { askFormHtml, type OpenForm, onListHtml } from "./open-link.html";

// Every word the page shows (English, US pilot).
const text = {
  offer: (name: string | null) => `${name ? `Hi ${name}` : "Hi"}, can you take this job?`,
  addressLater: "Full address after you accept",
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
};

const linkEnded = (line?: string): Message => ({
  status: 410,
  icon: icons.clock,
  title: "This link has ended",
  isSigned: true,
  ...(line ? { line } : {}),
});

type Over = Exclude<
  LinkPageState,
  "waiting" | "new_browser" | "taken" | "in_business" | "open" | "asked" | "ended" | "not_found"
>;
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
  withdrawn: (b) => ({
    status: 200,
    icon: icons.check,
    title: "You’re off the list",
    line: `Changed your mind? ${reach(b)} ${b.name}.`,
    isSigned: true,
  }),
  full: (b) => ({
    status: 409,
    icon: icons.personCheck,
    title: "Enough people asked for this job",
    line: `Still free? ${reach(b)} ${b.name}.`,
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

const inBusiness = (name: string | null): Message => ({
  status: 200,
  icon: icons.check,
  title: `This job is in ${name ?? "your business"} now`,
  line: "Open it in the app.",
});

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
  tooManyAsks: {
    status: 429,
    icon: icons.clock,
    title: "Too many people asked from here",
    line: "This ask was not saved. Try again in an hour.",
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

export interface DigitsForm {
  /** The path of the link; both forms post under it. */
  path: string;
  /** What was typed, only when it is 4 numbers. */
  typed?: string | undefined;
  isNotFour?: boolean;
}
export interface PageForm extends DigitsForm {
  /** The page as it is, after a press with a form that is not one of ours. */
  isBadForm?: boolean;
  /** What was typed on a link for anyone, and which fields are wrong. */
  open?: OpenForm;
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

/** The offer, or a taken job that waits for the digits in a new browser. */
function askingPage(view: Shown, business: Business, form: DigitsForm, now: Date) {
  const { state, facts, logoUrl, triesLeft } = view;
  const status = form.isNotFour ? 400 : triesLeft === null ? 200 : 422;
  const show = (parts: string[], buttons: string) => ({
    status: status as PageStatus,
    html: barPage({ business, logoUrl }, parts, buttons),
  });
  const underDigits = triesLeft === null ? "" : p(text.newNumber(business), "note");
  if (state === "new_browser" || !facts) {
    const card = digitsCard(form, triesLeft, `<h1>${text.openTitle}</h1>`);
    return show([card, underDigits], mainButton(text.open));
  }
  const noApp = `<p class="note"><span>${icons.check}${text.noApp}</span><span>${icons.check}${text.noSignUp}</span></p>`;
  return show(
    [
      offerCard(facts, now, text.offer(firstName(facts.name)), text.addressLater),
      digitsCard(form, triesLeft),
      underDigits || noApp,
    ],
    `${mainButton(text.accept)}<form method="post" action="${form.path}/decline"><button type="submit" class="quiet">${text.decline}</button></form>`,
  );
}

const message = (words: Message, shown?: Head) => ({
  status: words.status,
  html: messageHtml(words, shown),
});

/** The job in the browser that has it. */
function takenPage(view: Shown, business: Business, form: PageForm, now: Date) {
  const { facts, job, logoUrl } = view;
  // A customer with an open job can't be erased, so this can't happen. Never half a job.
  if (!job || !facts) return message(linkEnded());
  const html = jobDetailsHtml({ business, logoUrl, facts, job }, form.path, now);
  return { status: (form.isBadForm ? 400 : 200) as PageStatus, html };
}

/** A link for anyone: the form, or who is on the list. */
const openPage = (
  state: "open" | "asked",
  head: Head,
  facts: Facts,
  { path, open }: PageForm,
  now: Date,
): { status: PageStatus; html: string } =>
  state === "asked"
    ? { status: 200, html: onListHtml(head, facts, path, now) }
    : { status: open ? 400 : 200, html: askFormHtml(head, facts, path, now, open) };

/** The page of a state, and its status. `form` is where its buttons post. */
export function linkPageHtml(
  view: Shown,
  form: PageForm,
  now: Date,
): { status: PageStatus; html: string } {
  const { state, business, facts, logoUrl } = view;
  if (state === "not_found") return message(plain.badLink);
  if (state === "ended" || !business) return message(linkEnded());
  if (state === "done" && view.money) {
    return { status: 200, html: closedHtml({ business, logoUrl }, view.money, now) };
  }
  if (state === "in_business") {
    return message(inBusiness(view.inBusiness), { business, logoUrl });
  }
  if (state === "open" || state === "asked") {
    // The database gives both their facts. Never half a job.
    if (!facts) return message(linkEnded());
    return openPage(state, { business, logoUrl }, facts, form, now);
  }
  if (state !== "waiting" && state !== "new_browser" && state !== "taken") {
    return message(over[state](business, view.wasTaken), { business, logoUrl });
  }

  return state === "taken"
    ? takenPage(view, business, form, now)
    : askingPage(view, business, form, now);
}
