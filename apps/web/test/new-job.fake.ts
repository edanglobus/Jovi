// The New job panel on the shell, for the short form tests (B380).
// Assumed markup: the panel is the shared Drawer (`role="dialog"` on `document.body`); each field's
// wrapper is `[data-field]`, its problem `[data-error="<path>"]`; chips and segments are
// `role="radio"`; inputs keep `name` (phone, customerName, address, price, aptNote, customerEmail,
// notes, day, time, customFields.<key>); Length is `<select name="length">`, its Other minutes
// `<input name="durationMinutes">`.
import type { BusinessActions } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import { AppShell } from "../src/features/shell";
import { Messages } from "../src/features/ui";
import { createQueryClient } from "../src/query-client";
import { A, api, auth, DRAIN, defaults, ME, NOW, OFF, OWNER } from "./new-job-api.fake";
import { pickDay, pickTime, timeOf } from "./pick-time.fake";

export * from "./new-job-api.fake";

export const asked = (route: string) => api.calls.filter((one) => one.route === route);
export const bodyOf = (route: string, index = 0) => asked(route)[index]?.input.body;
/** The writes, in order. */
export const writes = () =>
  api.calls
    .map((one) => one.route)
    .filter((route) => ["createJob", "sendOffers", "assignJob"].includes(route));

/** The new look (B908); off again after each `setUp`. */
export const newLook = { isOn: false };

let host: HTMLElement;
let root: Root;
export let client: QueryClient;
let shown: { businesses: BusinessActions; page: ReactNode };

export const settle = async (ms = 5) => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
};

const plainClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
let newClient = plainClient;
/** Call after `setUp`: the page's own client, which drops what a refused read held (B566). */
export function onAppClient() {
  newClient = createQueryClient;
  client = newClient();
}

export function setUp() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // `now` here and not `setSystemTime` after: a clock moved back makes a frame take up to 31 ms, longer
  // than one `settle`, so the focus came late about 1 time in 16.
  vi.useFakeTimers({ shouldAdvanceTime: false, now: NOW });
  api.calls = [];
  api.answers = defaults();
  api.off = [OFF];
  auth.userId = ME;
  newLook.isOn = false;
  sessionStorage.clear();
  newClient = plainClient;
  client = newClient();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
}

export function tearDown() {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
}

export async function render(
  businesses: Record<string, readonly string[]> = { [A]: OWNER },
  page: ReactNode = null,
) {
  shown = { businesses: businesses as never, page };
  act(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          Messages,
          null as never,
          createElement(
            AppShell,
            { pathname: "/", businesses: shown.businesses, isNewLook: newLook.isOn } as never,
            page,
          ),
        ),
      ),
    ),
  );
  await settle();
}

/** The page closed and opened again: a new root and new reads on the same tab storage. */
export async function reload() {
  act(() => root.unmount());
  client = newClient();
  root = createRoot(host);
  await render(shown.businesses, shown.page);
}

export const clean = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const visible = (node: Element) => node.closest("[hidden]") === null;
/** The New job panel, or null. */
export const panel = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (one) => clean(one.querySelector("h2")) === "New job",
  ) ?? null;
export const text = () => clean(panel());
export const fields = () =>
  [...(panel()?.querySelectorAll("[data-field]") ?? [])]
    .filter(visible)
    .map((one) => one.getAttribute("data-field"));
export const buttonIn = (scope: ParentNode | null, name: string) =>
  [...(scope?.querySelectorAll<HTMLElement>("button") ?? [])]
    .filter(visible)
    .find((one) => clean(one) === name || one.getAttribute("aria-label") === name);
export const button = (name: string) => buttonIn(panel(), name);
const MAIN =
  /^(Next: .+|Fix the phone|Ask .+|Send to .+|Assign to .+|Take it myself|Create job|Create anyway)$/;
export const mainButton = () =>
  [...(panel()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((one) =>
    MAIN.test(clean(one)),
  );
export const input = (name: string) => {
  const found = panel()?.querySelector<HTMLInputElement>(`[name="${name}"]`) ?? null;
  return found && visible(found) ? found : null;
};
export const shownIn = (name: string) => {
  const value = input(name)?.value;
  return name === "time" && value ? timeOf(value) : value;
};
export const errorOf = (path: string) =>
  clean(panel()?.querySelector(`[data-error="${path}"]`) ?? null);
export const field = (name: string) =>
  panel()?.querySelector<HTMLElement>(`[data-field="${name}"]`) ?? null;
/** The chips or segments of a field. */
export const choices = (name: string) => [
  ...(field(name)?.querySelectorAll<HTMLElement>('[role="radio"], [role="checkbox"]') ?? []),
];
/** Its name, without the line by it (a tech's status). */
const nameOf = (one: HTMLElement) =>
  clean(one.querySelector("[data-pick]") ?? one.closest("label") ?? one);
export const choice = (name: string, label: string) =>
  choices(name).find((one) => nameOf(one).startsWith(label));
export const picked = (name: string) =>
  choices(name)
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(nameOf);

export async function press(target: HTMLElement | null | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
export const pressButton = (name: string) => press(button(name));
export const pressMain = () => press(mainButton());
export const pick = (name: string, label: string) => press(choice(name, label));
export const openNewJob = () => press(buttonIn(host, "New job"));
export const toolbarButton = () => buttonIn(host, "New job");

export async function open(businesses?: Record<string, readonly string[]>) {
  await render(businesses);
  await openNewJob();
}
export const openMore = () =>
  press(button("Add email, source or tax") ?? button("Show email, source and tax"));

export async function type(name: string, value: string) {
  const target = input(name);
  if (!target) throw new Error(`no field ${name}`);
  if (name === "day") return pickDay(target, value, press);
  if (name === "time") return pickTime(target, value, settle);
  const proto = Object.getPrototypeOf(target);
  const setValue = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  act(() => {
    setValue?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

export const lengthList = () =>
  panel()?.querySelector<HTMLSelectElement>('select[name="length"]') ?? null;
export async function chooseLength(label: string) {
  const list = lengthList();
  const option = [...(list?.options ?? [])].find((one) => clean(one) === label);
  if (!list || !option) throw new Error(`no length ${label}`);
  act(() => {
    list.value = option.value;
    list.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

/** A whole job: phone, address and a type with no fields of its own. */
export async function fillJob() {
  await type("phone", "718-555-0142");
  await type("address", "412 7th Ave");
  await pick("jobTypeId", "Drain cleaning");
}

export const draftKey = (userId = ME, businessId = A) => `jovi.newJob.${userId}.${businessId}`;
/** A draft as the tab held it before this change. */
export const oldDraft = (parts: Record<string, unknown> = {}) => ({
  id: "0193b6a0-7c00-7000-8000-0000000000f9",
  phone: "718-555-0142",
  customerName: "",
  email: "",
  address: "412 7th Ave",
  aptNote: "",
  jobTypeId: DRAIN,
  durationMinutes: null,
  customFields: {},
  price: "",
  when: "now",
  scheduledAt: null,
  urgent: false,
  leadSource: null,
  notes: "",
  picked: null,
  who: "free",
  ...parts,
});
export const keepDraft = (parts: Record<string, unknown> = {}, key = draftKey()) =>
  sessionStorage.setItem(key, JSON.stringify(oldDraft(parts)));
