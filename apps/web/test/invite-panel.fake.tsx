// The invite form in its side panel on the Team page (B479): find, type, pick and press, on top of
// people-panel.fake.tsx. Never shipped.
// Assumed markup: the panel is the `Drawer` (`role="dialog"`); a field is a `<label for>` with its
// `<input>`, its error in the line `aria-describedby` points to; "Send it by" is a `Segmented`
// (`role="radio"`); a share choice is a radio in a `<label>`, with the shared − and + stepper; a way of
// the ready step is a button or a link (`DrawerActions`); an invite waits in a `DataTable` (a row, or an
// `<li>` under 900 px).
import { act } from "react";
import { browser, clearWays, stubWays } from "./browser-ways.fake";
import { TOKEN_MARK } from "./invites.fake";
import { cached, host, named, words } from "./jobs-page.fake";
import {
  calm,
  setUp as firstSetUp,
  tearDown as firstTearDown,
  openPage,
  press,
} from "./people-panel.fake";

export function setUp() {
  firstSetUp();
  stubWays();
}
export function tearDown() {
  clearWays();
  firstTearDown();
}

/** The invite panel: the dialog on top. A tech beside the page is a region. */
export const panel = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1) ?? null;
const thePanel = () => {
  const found = panel();
  if (!found) throw new Error("No invite panel is open");
  return found;
};
export const panelTitle = () => words(panel()?.querySelector("h2"));
export const panelWords = () => words(panel());

export function maybeField(label: string) {
  const found = [...(panel()?.querySelectorAll("label") ?? [])].find(
    (one) => words(one) === label && one.htmlFor !== "",
  );
  const input = found ? document.getElementById(found.htmlFor) : null;
  return input instanceof HTMLInputElement ? input : undefined;
}
export function field(label: string) {
  const input = maybeField(label);
  if (!input) throw new Error(`No field "${label}" in "${panelWords()}"`);
  return input;
}
/** The field's line: its error or hint. */
export const note = (label: string) =>
  (field(label).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => words(document.getElementById(id)))
    .join(" ")
    .trim();
export async function typeIn(label: string, text: string) {
  const input = field(label);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const ways = () => [...(panel()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])];
export const wayNames = () => ways().map(words);
export const pickedWay = () =>
  words(ways().find((one) => one.getAttribute("aria-checked") === "true"));
export async function pickWay(name: string) {
  const way = ways().find((one) => words(one) === name);
  if (!way) throw new Error(`No way "${name}" in "${panelWords()}"`);
  await press(way);
}

/** A share choice of the form, by the start of its words. */
export function choice(name: string) {
  const found = [...thePanel().querySelectorAll<HTMLInputElement>("input[type=radio]")].find(
    (one) => words(one.closest("label")).startsWith(name),
  );
  if (!found) throw new Error(`No share choice "${name}" in "${panelWords()}"`);
  return {
    press: () => press(found),
    picked: found.checked,
    words: words(found.closest("label")),
    group: found.name,
  };
}
/** Picks a share of the form's own and steps to it from `from`. */
export async function pickShare(name: string, from: number, to: number) {
  await choice(name).press();
  for (let at = from; at !== to; at += Math.sign(to - from)) {
    const step = named(thePanel(), to > at ? "Raise share" : "Lower share");
    if (!step) throw new Error("No share stepper");
    act(() => step.click());
  }
  await calm();
}

/** The smallest part of the panel that holds the message. */
export const messageBox = () =>
  words(
    [...(panel()?.querySelectorAll("*") ?? [])]
      .filter((one) => /on Servlex\b/.test(words(one)))
      .at(-1),
  );

export const inPanel = (name: string) => named(thePanel(), name);
export async function pressMain(name: string) {
  const target = inPanel(name);
  if (!target) throw new Error(`No button "${name}" in "${panelWords()}"`);
  await press(target);
}
/** A way of the ready step, by its words. */
export const readyWay = (name: string | RegExp) =>
  [...(panel()?.querySelectorAll<HTMLElement>("a, button") ?? [])].find((one) =>
    typeof name === "string" ? words(one) === name : name.test(words(one)),
  );
export const hrefOf = (name: string) => readyWay(name)?.getAttribute("href");

export async function openForm() {
  await openPage("/team");
  await press(named(host, "Invite a tech"));
}
export const BUTTONS = {
  Text: "Open Messages",
  WhatsApp: "Open WhatsApp",
  Email: "Send email invite",
} as const;
export type Way = keyof typeof BUTTONS;
export const LUIS_TYPED = "(512) 555-0163";
export const LUIS_EMAIL = "luis@example.com";

/** Fills the open form for Luis. */
export async function fillLuis(way: Way) {
  await pickWay(way);
  await typeIn("Name", "Luis Perez");
  if (way === "Email") await typeIn("Email", LUIS_EMAIL);
  else await typeIn("Mobile phone", LUIS_TYPED);
}
/** Opens Team, fills the form for Luis and presses its button. */
export async function inviteLuis(way: Way) {
  await openForm();
  await fillLuis(way);
  await pressMain(BUTTONS[way]);
}

/** The link as copied from the ready step. */
export async function copyLink() {
  await press(readyWay("Copy the link"));
  return browser.copied.at(-1);
}

/** Everything a person could read or find on the page: text, attributes and typed values. */
export const pageHolds = (text: string) =>
  document.body.outerHTML.includes(text) ||
  [...document.querySelectorAll("input")].some((one) => one.value.includes(text));
export const linkIsNowhere = () => !pageHolds(TOKEN_MARK) && !cached().includes(TOKEN_MARK);

/** The table (or cards) of waiting invites; null when there is none. */
export const waitingList = () =>
  [...host.querySelectorAll<HTMLElement>("table, ul")].find((one) =>
    /waiting to join/i.test(
      `${one.getAttribute("aria-label")} ${words(one.querySelector("thead"))}`,
    ),
  ) ?? null;
export const waitingRows = () => [
  ...(waitingList()?.querySelectorAll<HTMLElement>("tbody tr, li") ?? []),
];
export const waitingRow = (name: string) => {
  const row = waitingRows().find((one) => words(one).includes(name));
  if (!row) throw new Error(`No waiting invite of "${name}"`);
  return row;
};
export async function openWaiting(name: string) {
  await press(waitingRow(name));
}
