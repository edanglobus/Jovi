// The Customers and Team pages with their panels (B469), in the app's shell on a small test router, in
// happy-dom. The API and the signed in person are people-api.fake.ts. Never shipped.
// Assumed markup: a page row is a `<tbody><tr>` a press opens; the panel is the shared `Drawer`, with
// `<section>`s headed by an `h3`, its job rows `<li>`s with one button each, and its buttons in a
// `<footer>`; the share choices are radios with their words in a `<label>` (or in themselves).
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useLocation,
} from "@tanstack/react-router";
import { act, type ReactElement } from "react";
import { expect } from "vitest";
import { CustomersPage } from "../src/features/customers";
import { JobsPage } from "../src/features/jobs";
import { MoneyPage } from "../src/features/money";
import { AppShell } from "../src/features/shell";
import { TeamPage } from "../src/features/team";
import { fill } from "./close-job.fake";
import {
  auth,
  dialog,
  press as firstPress,
  setUp as firstSetUp,
  host,
  inDialog,
  lines,
  openFresh,
  PANEL,
  section,
  tearDown as takeDown,
  wait,
  words,
} from "./jobs-page.fake";
import { authChanged, drift, fakeAuth, fillWorld } from "./people-api.fake";

export * from "./people-api.fake";

function Frame() {
  const { pathname } = useLocation();
  return (
    <AppShell pathname={pathname} businesses={fakeAuth.useBusinesses() as never}>
      <Outlet />
    </AppShell>
  );
}

function makeRouter(url: string) {
  const top = createRootRoute({ component: Frame });
  const route = (path: string, component: () => React.ReactNode) =>
    createRoute({ getParentRoute: () => top, path, component });
  return createRouter({
    routeTree: top.addChildren([
      route("/customers", CustomersPage),
      route("/team", TeamPage),
      route("/jobs", JobsPage),
      route("/money", MoneyPage),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}
let router: ReturnType<typeof makeRouter>;

export function setUp() {
  firstSetUp();
  sessionStorage.clear();
  fillWorld();
}
export function tearDown() {
  takeDown();
  // Checked last, so a fake that broke the contract is named and not taken for the page's fault.
  expect(drift).toEqual([]);
}

/** Two frames after a panel closes Base UI takes it away: over 50 ms with the press's own wait. */
export const calm = () => wait(60);

/** `around` puts the page in something, such as the app's own query client. */
export async function openPage(
  url: string,
  around: (page: ReactElement) => ReactElement = (page) => page,
) {
  router = makeRouter(url);
  await openFresh(around(<RouterProvider router={router} />));
  await calm();
}
export const url = () => router.state.location.href;
/** Goes where a link goes, whichever kind of link it is. */
export async function follow(link: Element | null | undefined) {
  const href = link?.getAttribute("href");
  if (!href) throw new Error("No link to follow");
  await act(async () => router.history.push(href));
  await calm();
}
export async function setBusinesses(businesses: Record<string, string[]>) {
  await act(async () => {
    auth.businesses = businesses;
    authChanged();
  });
  await calm();
}

export async function press(target: HTMLElement | null | undefined) {
  await firstPress(target);
  await calm();
}
/** Escape as the browser sends it: to what has the focus, or to this. */
export async function pressEscape(target: Element | null = document.activeElement) {
  act(() => {
    (target ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await calm();
}

export const pageRow = (text: string) => {
  const row = [...host.querySelectorAll<HTMLElement>("tbody tr")].find((one) =>
    words(one).includes(text),
  );
  if (!row) throw new Error(`No row with "${text}"`);
  return row;
};
export const pressRow = (text: string) => press(pageRow(text));
/** Presses a button as a person does: it has the focus first. */
export async function pressFocused(target: HTMLElement | null | undefined) {
  act(() => target?.focus());
  await press(target);
}

/** The keyboard's way into a row or card of `DataTable` (the browser turns Enter into its click). */
export const openerOf = (row: Element | null | undefined) =>
  row?.querySelector<HTMLButtonElement>("button[data-row-open]") ?? null;
/** Is the row marked as the open one? */
export const isMarked = (row: Element) =>
  openerOf(row)?.getAttribute("aria-current") === "true" &&
  row.classList.contains("bg-bg-brand-subtle");
/** The page's table whose first column has this name. */
export const tableOf = (firstColumn: string) =>
  [...host.querySelectorAll("table")].find((one) => words(one.querySelector("th")) === firstColumn);
export const headersOf = (table: Element | undefined) =>
  [...(table?.querySelectorAll("thead th") ?? [])].map(words);
/** Each cell of a row as its lines. */
export const cellsOf = (row: Element | undefined) =>
  [...(row?.querySelectorAll("td") ?? [])].map(lines);
/** Under 900 px: the card with these words. */
export const cardOf = (text: string) => {
  const card = [...host.querySelectorAll<HTMLElement>("li")].find((one) =>
    words(one).includes(text),
  );
  if (!card) throw new Error(`No card with "${text}"`);
  return card;
};
/** Types in the page's search box with these words in it, and waits longer than any debounce. */
export async function searchFor(placeholder: string, text: string, ms = 300) {
  const input = host.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`);
  if (!input) throw new Error(`No search box "${placeholder}"`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(ms);
}

export const panels = () => [...document.querySelectorAll<HTMLElement>(PANEL)];
export const title = () => words(dialog()?.querySelector("h2"));
export const panelText = () => words(dialog());
export const link = (name: string) =>
  [...(dialog()?.querySelectorAll("a") ?? [])].find((one) => words(one) === name);
export const dimmed = () => document.querySelector('[class*="bg-text-primary/40"]');
export const confirm = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
/** The job rows of a part of the panel, from the top. */
export const jobRows = (part: string) =>
  [...(section(part)?.querySelectorAll("li") ?? [])].map(words);
export async function pressJob(part: string, text: string) {
  const row = [...(section(part)?.querySelectorAll<HTMLElement>("li") ?? [])].find((one) =>
    words(one).includes(text),
  );
  if (!row) throw new Error(`No job "${text}" in ${part}`);
  const button = row.querySelector<HTMLElement>("button");
  if (!button) throw new Error(`The job "${text}" can't be pressed`);
  await press(button);
}
/** Corrects the open job to $200 and presses Save. */
export async function correctIt() {
  await press(inDialog("Correct the amount"));
  await fill("New price", "200.00");
  // The label holds its hint too.
  const reason = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith("Reason"),
  );
  await fill(words(reason), "Extra work");
  await wait(400);
  await press(inDialog("Save correction"));
}
/** The way back above the title, by its words. */
export const back = (name: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
/** A job number as shown: built, never written, so the raw color check skips it. */
export const numbered = (n: number) => `#${n}`;

const isRadio = "input[type=radio], [role=radio]";
/** A share choice by the start of its words. */
export function share(name: string) {
  const all = [...(section("Tech share")?.querySelectorAll<HTMLElement>(isRadio) ?? [])];
  const found = all.find((one) => words(one.closest("label") ?? one).startsWith(name));
  if (!found) throw new Error(`No share choice "${name}"`);
  return {
    press: () => press(found),
    picked: (found as HTMLInputElement).checked || found.getAttribute("aria-checked") === "true",
    off:
      (found as HTMLInputElement).disabled === true ||
      found.getAttribute("aria-disabled") === "true",
  };
}

/** The panel's tabs in the new look (B915), from the first; none in the look of today. */
const tabs = () => [...(dialog()?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
export const tabNames = () => tabs().map(words);
export const tab = (name: string) => tabs().find((one) => words(one) === name);
export const shownTab = () =>
  words(tabs().find((one) => one.getAttribute("aria-selected") === "true"));
/** The part of the panel the shown tab holds. */
export const shownPart = () =>
  dialog()?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])') ?? null;
/** The colored word of a step, in the page or its panel. */
export const stepWord = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('span[class*="text-step-"]')].find(
    (one) => words(one) === name,
  );
