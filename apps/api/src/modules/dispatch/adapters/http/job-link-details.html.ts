// The job in the browser that has it, and the reasons to give it back (B655).
// Layout from design/v4/job-by-link (page-3, 7); words not in a picture are ours.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b655.md ("Pages")
import {
  callUrl,
  directionsUrl,
  formatMoney,
  type GiveBackReason,
  giveBackReasons,
  type MovableStatus,
  smsUrl,
  taxPercentText,
} from "@jovi/shared";
import { escapeHtml } from "../../../../platform/html";
import { giveBackWords } from "../../application/job-link-page";
import type { HeldJob } from "../../application/ports";
import {
  type Business,
  barPage,
  type Facts,
  firstName,
  icons,
  p,
  reach,
  sayCard,
  timeText,
} from "./job-link-shell.html";

export interface ShownJob {
  business: Business;
  logoUrl: string | null;
  facts: Facts;
  job: HeldJob;
}

// Every word the two pages show (English, US pilot). The reasons are in application/job-link-page.ts.
const text = {
  steps: { accepted: "Accepted", on_the_way: "On the way", arrived: "Arrived", done: "Closed" },
  title: { accepted: "It’s yours", on_the_way: "On your way", arrived: "You’ve arrived" },
  directions: "Directions",
  call: "Call",
  text: "Text",
  yes: "Yes",
  no: "No",
  note: "Note",
  told: (price: string) => `${price} told on the phone`,
  keep: (percent: number) => `You keep ${percent}%`,
  keepPlusParts: (percent: number) => `You keep ${percent}%, plus parts`,
  plusParts: "Plus the parts you pay for",
  changedBy: (b: Business) => `Changed by ${b.name}`,
  tax: (rate: string) => `${rate} tax`,
  taxOnTop: "Added on top of the price",
  comeBack: "Come back from the same link, on this phone.",
  move: { on_the_way: "I’m on my way", arrived: "I’ve arrived" },
  cantDoIt: "I can’t do this job",
  finished: (b: Business) => `Finished? ${reach(b)} ${b.name} to close the job.`,
  back: "Job",
  giveBackTitle: "Give the job back?",
  giveBackWhy: (b: Business) => `${b.name} finds someone else. You can’t open this job again.`,
  pick: "Pick a reason.",
  giveBack: "Give it back",
  keepJob: "Keep the job",
  tooLate: "It’s too late to give it back here",
  tooLateWhy: (b: Business) => `You’ve arrived. Can’t finish? ${reach(b)} ${b.name}.`,
};

const style = [
  ".steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.375rem;list-style:none;margin:0 0 1.5rem;padding:0;font-size:.8125rem;color:#5A6270}",
  ".steps li{border-top:4px solid #E6E3DC;padding-top:.5rem;overflow-wrap:break-word}.steps .on{border-color:#155EEF}.steps [aria-current]{color:#0E1B2B;font-weight:500}",
  ".job h1{font-size:1.75rem}.job>.muted{margin-top:.25rem}",
  ".ways{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;margin-top:1.25rem}",
  ".ways a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.375rem;min-height:4.25rem;padding:.5rem .25rem;border-radius:1rem;background:#EFF4FF;color:#155EEF;font-size:.9375rem;font-weight:500;text-align:center;text-decoration:none}",
  ".rows{padding:0}.rows .fact{align-items:flex-start;padding:.875rem 1rem}.rows svg{margin-top:.125rem;color:#5A6270}.rows .muted{display:block}.lines b{white-space:pre-line}",
  ".end{font-size:1rem;color:#0E1B2B;font-weight:500}",
  "a.quiet{display:flex;align-items:center;justify-content:center;min-height:2.75rem;margin-top:.25rem;color:#3B4350;font-weight:500;text-decoration:none}",
  ".back{display:inline-flex;align-items:center;gap:.25rem;justify-self:start;min-height:2.75rem;margin:-.25rem 0;color:#155EEF;font-size:1.0625rem;text-decoration:none}",
  ".why{padding:0 .25rem}.why h1{margin-bottom:.375rem}.why p{line-height:1.4}",
  ".pick{padding:0}.pick label{display:flex;align-items:center;gap:.75rem;min-height:3.375rem;padding:.875rem 1rem;font-weight:500;cursor:pointer}.pick label+label{border-top:1px solid #E6E3DC}.pick span{flex:1;min-width:0}",
  ".pick input{appearance:none;flex:none;width:1.375rem;height:1.375rem;margin:0;padding:0;border:2px solid #6F7682;border-radius:50%;cursor:pointer}.pick input:checked{border:.4375rem solid #0E1B2B}",
  ".why .error{margin-top:.5rem}",
  // "Accepted" and "Directions" stay whole on the smallest phone.
  "@media(max-width:22.5rem){.job{padding:1rem}.steps{gap:.25rem;font-size:.75rem}.ways a{padding:.5rem 0;font-size:.875rem}}",
  "a:focus-visible{outline:3px solid #0E1B2B;outline-offset:2px}",
].join("");

const stepOrder = ["accepted", "on_the_way", "arrived", "done"] as const;
/** The one button of a status. None once arrived, until B656 puts Close the job there. */
const nextMove: Record<HeldJob["status"], MovableStatus | null> = {
  accepted: "on_the_way",
  on_the_way: "arrived",
  arrived: null,
};

function stepsHtml(status: HeldJob["status"]) {
  const reached = stepOrder.indexOf(status);
  const items = stepOrder.map((step, place) => {
    const now = step === status ? ' aria-current="step"' : "";
    return `<li${place <= reached ? ' class="on"' : ""}${now}>${text.steps[step]}</li>`;
  });
  return `<ol class="steps">${items.join("")}</ol>`;
}

const way = (href: string, mark: string, words: string) =>
  `<a href="${escapeHtml(href)}">${mark}${words}</a>`;

const row = (mark: string, title: string, lines: string[], kind = "") =>
  `<div class="fact ${kind}">${mark}<div><b>${escapeHtml(title)}</b>${lines.map((line) => `<span class="muted">${escapeHtml(line)}</span>`).join("")}</div></div>`;

/** Plain digits for a number: a car year is 2008, never 2,008. */
const fieldValue = (value: HeldJob["fields"][number]["value"]) =>
  typeof value === "boolean" ? (value ? text.yes : text.no) : String(value);

/** What is missing gives no row. A price of $0.00 was told to the customer too. */
function rowsHtml({ business, facts: { techPercent }, job }: ShownJob) {
  const changed = job.shareChanged ? [text.changedBy(business)] : [];
  const { quotedPriceCents: price } = job;
  return [
    '<div class="card rows">',
    row(icons.place, job.address, []),
    ...job.fields.map(({ label, value }) => row(icons.briefcase, fieldValue(value), [label])),
    job.notes ? row(icons.message, job.notes, [text.note], "lines") : "",
    price === null
      ? row(icons.wallet, text.keep(techPercent), [text.plusParts, ...changed])
      : row(icons.wallet, text.told(formatMoney(price)), [
          text.keepPlusParts(techPercent),
          ...changed,
        ]),
    job.taxBasisPoints
      ? row(icons.percent, text.tax(taxPercentText(job.taxBasisPoints)), [text.taxOnTop])
      : "",
    "</div>",
  ].join("");
}

/** `path` is the path of the link: the button posts under it. */
export function jobDetailsHtml(shown: ShownJob, path: string, now: Date): string {
  const { business, facts, job } = shown;
  const name = firstName(facts.name);
  const title = `${text.title[job.status]}${name ? `, ${name}` : ""}`;
  const { name: customer, phone } = job.customer;
  const about = [facts.jobType, customer, timeText(facts, now)].filter(Boolean).join(" · ");
  const card = [
    `<div class="card job">${stepsHtml(job.status)}<h1>${escapeHtml(title)}</h1>`,
    p(about, "muted"),
    '<div class="ways">',
    way(directionsUrl(job.address, "web"), icons.directions, text.directions),
    way(callUrl(phone), icons.phone, text.call),
    way(smsUrl(phone, ""), icons.message, text.text),
    "</div></div>",
  ].join("");
  const next = nextMove[job.status];
  const bar = next
    ? `<form method="post" action="${path}/status"><button type="submit" name="status" value="${next}">${next === "arrived" ? icons.place : icons.directions}${text.move[next]}</button></form><a class="quiet" href="${path}/give-back">${text.cantDoIt}</a>`
    : "";
  const parts = [card, rowsHtml(shown), p(text.comeBack, "note")];
  if (!next) parts.push(p(text.finished(business), "note end"));
  return barPage(shown, parts, bar, style);
}

const backLink = (path: string) =>
  `<a class="back" href="${path}">${icons.chevronLeft}${text.back}</a>`;

const reasonHtml = (key: GiveBackReason, more: string) =>
  `<label><span>${escapeHtml(giveBackWords[key])}</span><input type="radio" name="reason" value="${key}" required${more}></label>`;

/** No reason is picked at first: a picked one would be sent by mistake. */
export function giveBackHtml(shown: ShownJob, path: string, isPickMissing: boolean): string {
  const { business } = shown;
  const parts = [
    backLink(path),
    `<div class="why"><h1 id="ask">${text.giveBackTitle}</h1>${p(text.giveBackWhy(business), "muted")}`,
    isPickMissing ? `<p class="error" id="error" role="alert">${text.pick}</p>` : "",
    `</div><form id="give" method="post" action="${path}/give-back"><div class="card pick" role="radiogroup" aria-labelledby="ask"${isPickMissing ? ' aria-describedby="error" aria-invalid="true"' : ""}>`,
    ...giveBackReasons.map((key, place) =>
      reasonHtml(key, isPickMissing && place === 0 ? " autofocus" : ""),
    ),
    "</div></form>",
  ];
  const bar = `<button type="submit" form="give">${icons.back}${text.giveBack}</button><a class="quiet" href="${path}">${text.keepJob}</a>`;
  return barPage(shown, parts, bar, style);
}

/** They have arrived: silence would let them think someone else is coming. */
export const tooLateHtml = (shown: ShownJob, path: string): string =>
  barPage(
    shown,
    [backLink(path), sayCard(icons.clock, text.tooLate, text.tooLateWhy(shown.business))],
    "",
    style,
  );
