// Words and layout of a link for anyone (B663): the form with a name and a phone, and the page of who is
// on the list. Its messages (off the list, enough people) are with the others in job-link.html.ts.
// Layout from design/v4/job-by-link (page-12, 13); words not in a picture are ours.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { look } from "../../../../platform/customer-look";
import { escapeHtml } from "../../../../platform/html";
import {
  areaText,
  barPage,
  type Facts,
  firstName,
  type Head,
  icons,
  offerCard,
  p,
  signature,
  timeText,
} from "./job-link-shell.html";

export const openFields = ["name", "phone"] as const;
export type OpenField = (typeof openFields)[number];
export interface OpenForm {
  typed: Record<OpenField, string>;
  wrong: ReadonlySet<OpenField>;
}

const text = {
  ask: "Open job, who can take it?",
  addressLater: "Full address if you get the job",
  label: { name: "Your name", phone: "Mobile phone" },
  wrong: {
    name: "Type your name, up to 60 letters. No web address.",
    phone: "Type a phone number with its area code, like 512-555-0134.",
  },
  phoneWhy: "If you get it, the job comes to this number.",
  want: "I want this job",
  onList: (name: string | null) => `You’re on the list${name ? `, ${name}` : ""}`,
  picks: (business: string) => `${business} picks who gets it`,
  job: "Job",
  when: "When",
  where: "Where",
  whereLater: "If you get the job",
  keep: "You keep",
  updates: "This page updates by itself.",
  quit: "I don’t want it any more",
};

const formStyle = [
  ".who label+*{margin-top:.5rem}.who input{height:3rem;font-size:1.125rem;font-weight:400;letter-spacing:0;border-width:1px}",
  ".who label{font-size:1rem;font-weight:500}.who input~label{margin-top:1rem}.who #why{margin-top:.5rem}",
].join("");
const listStyle = [
  ".on{display:flex;align-items:center;gap:.5rem;font-weight:500}.top .on{color:#155EEF}.on span{min-width:0}",
  ".list .top h1{font-size:1.75rem;margin-bottom:0}",
  `dl{margin:0 1.25rem;border-top:2px dashed #CADCFF}dl div{display:flex;justify-content:space-between;gap:1rem;padding:.875rem 0}dl div+div{border-top:1px solid ${look.line}}`,
  `dt{flex:none;color:${look.quiet}}dd{margin:0;min-width:0;text-align:right;font-weight:500}.keep dd{color:#0B7A55}`,
  ".bar button.quiet{margin-top:0}",
].join("");

const inputs: Record<OpenField, string> = {
  name: 'type="text" autocomplete="name" maxlength="60"',
  phone: 'type="tel" autocomplete="tel" maxlength="30"',
};

/** The first wrong field has the focus: on a small phone it is below the screen. */
function field(name: OpenField, { typed, wrong }: OpenForm, about: string) {
  const isWrong = wrong.has(name);
  const isFirst = isWrong && openFields.find((one) => wrong.has(one)) === name;
  const describedBy = [isWrong && `${name}-error`, about && "why"].filter(Boolean).join(" ");
  return [
    `<label for="${name}">${text.label[name]}</label>`,
    `<input id="${name}" name="${name}" ${inputs[name]} required value="${escapeHtml(typed[name])}"`,
    describedBy ? ` aria-describedby="${describedBy}"` : "",
    `${isWrong ? ' aria-invalid="true"' : ""}${isFirst ? " autofocus" : ""}>`,
    isWrong ? `<p class="error" id="${name}-error" role="alert">${text.wrong[name]}</p>` : "",
    about ? `<p class="muted" id="why">${about}</p>` : "",
  ].join("");
}

const blank: OpenForm = { typed: { name: "", phone: "" }, wrong: new Set() };

/** `path` is the path of the link: the buttons post under it. */
export const askFormHtml = (
  head: Head,
  facts: Facts,
  path: string,
  now: Date,
  form: OpenForm = blank,
) =>
  barPage(
    head,
    [
      offerCard(facts, now, text.ask, text.addressLater),
      `<form class="card ask who" id="ask" method="post" action="${path}/ask">`,
      field("name", form, ""),
      field("phone", form, text.phoneWhy),
      "</form>",
    ],
    `<button type="submit" form="ask">${icons.hand}${text.want}</button>`,
    formStyle,
  );

const row = (title: string, words: string, kind = "") =>
  `<div class="${kind}"><dt>${title}</dt><dd>${escapeHtml(words)}</dd></div>`;

export const onListHtml = (head: Head, facts: Facts, path: string, now: Date) =>
  barPage(
    head,
    [
      `<div class="card offer list"><div class="top"><p class="on">${icons.circleCheck}<span>${escapeHtml(text.onList(firstName(facts.name)))}</span></p>`,
      `<h1>${escapeHtml(text.picks(head.business.name))}</h1></div><dl>`,
      row(text.job, facts.jobType),
      row(text.when, timeText(facts, now)),
      row(text.where, areaText(facts) || text.whereLater),
      row(text.keep, `${facts.techPercent}%`, "keep"),
      "</dl></div>",
      p(text.updates, "note"),
      signature,
    ],
    `<form method="post" action="${path}/withdraw"><button type="submit" class="quiet">${text.quit}</button></form>`,
    listStyle,
  );
