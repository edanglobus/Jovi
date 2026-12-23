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
import { act } from "react";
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

export async function openPage(url: string) {
  router = makeRouter(url);
  await openFresh(<RouterProvider router={router} />);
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
/** Presses a row as a person does: it has the focus. */
export async function pressRow(text: string) {
  const row = pageRow(text);
  act(() => row.focus());
  await press(row);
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
  await fill("New amount", "200.00");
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
