// The web Job types tab of Settings (B475) in happy-dom: how to find its rows and its panel. The
// fake API is test/settings-page.fake.tsx. Never shipped.
// Assumed markup: the rows are the DataTable's (`tbody tr`, cards `li` under 900 px) with the columns
// name, usual price, tech share; a row's first button opens it. The panel is `role="dialog"`, the
// stop check `role="alertdialog"`. The panel's typed fields are, in order: name, price from, price
// to, then the percent (only with Own share). The share choice is two radios.
import { press, settle, words } from "./settings-page.fake";

export const rows = () =>
  [...document.querySelectorAll<HTMLElement>("tbody tr, li")].filter(
    (one) => one.querySelector("th") === null && !one.closest('[role="dialog"]'),
  );
export function rowOf(name: string): HTMLElement {
  const found = rows().find((one) => words(one).includes(name));
  if (!found) throw new Error(`no job type row ${name}`);
  return found;
}
/** The words of a table row's cells: name, usual price, tech share. */
export const cells = (name: string) => [...rowOf(name).querySelectorAll("td")].map(words);
export const openButton = (name: string) => rowOf(name).querySelector("button");

export const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
export const check = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
export const panelTitle = () => words(panel()?.querySelector("h2"));
export const panelSays = () => words(panel());

export const inputs = () => [
  ...(panel()?.querySelectorAll<HTMLInputElement>(
    'input:not([type="radio"]):not([type="checkbox"]):not([type="hidden"])',
  ) ?? []),
];
function input(at: number): HTMLInputElement {
  const found = inputs()[at];
  if (!found) throw new Error(`no field ${at} in the panel`);
  return found;
}
export const nameField = () => input(0);
export const fromField = () => input(1);
export const toField = () => input(2);
export const percentField = () => input(3);
/** The typed values with money and percent signs off. */
export const values = () => inputs().map((one) => one.value.replace(/[$,%]/g, "").trim());

function radios(): HTMLElement[] {
  const byRole = [...(panel()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])];
  return byRole.length > 0
    ? byRole
    : [...(panel()?.querySelectorAll<HTMLElement>('input[type="radio"]') ?? [])];
}
const labelOf = (one: HTMLElement) => {
  const by = one.getAttribute("aria-labelledby");
  return (
    one.getAttribute("aria-label") ||
    (by ? words(document.getElementById(by)) : "") ||
    words(one.closest("label")) ||
    words(one.id ? document.querySelector(`label[for="${one.id}"]`) : null) ||
    words(one)
  );
};
export const choice = (name: string) => radios().find((one) => labelOf(one).startsWith(name));
export const choices = radios;
export const isPicked = (name: string) => {
  const found = choice(name);
  if (!found) return false;
  return found instanceof HTMLInputElement
    ? found.checked
    : found.getAttribute("aria-checked") === "true";
};
export const pick = (name: string) => press(choice(name));

export const isOff = (one: HTMLElement | undefined) =>
  one?.hasAttribute("disabled") === true || one?.getAttribute("aria-disabled") === "true";

/** A press on the dimmed page, outside the panel. */
export async function pressOutside() {
  const { act } = await import("react");
  act(() => {
    const init = { bubbles: true, cancelable: true, button: 0 };
    document.body.dispatchEvent(new PointerEvent("pointerdown", { ...init, pointerType: "mouse" }));
    document.body.dispatchEvent(new MouseEvent("mousedown", init));
    document.body.dispatchEvent(new PointerEvent("pointerup", { ...init, pointerType: "mouse" }));
    document.body.dispatchEvent(new MouseEvent("mouseup", init));
    document.body.dispatchEvent(new MouseEvent("click", init));
  });
  await settle();
}
