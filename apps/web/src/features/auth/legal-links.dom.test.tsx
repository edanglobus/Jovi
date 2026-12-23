// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links): Privacy and Terms on the web's
// auth pages, on a stubbed fetch. `LEGAL_PAGES` is read when a page is drawn.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIGURED, loadPage, stubBrowser } from "../../../test/auth.fake";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const AGREE = "By creating an account, you agree to the Terms of Service and Privacy Policy.";

let host: HTMLElement;
let root: Root;
/** happy-dom would try to open the link's page. */
const stay = (event: Event) => event.preventDefault();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  window.addEventListener("click", stay);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.removeEventListener("click", stay);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(name: "LogInPage" | "CreateAccountPage", areLive = true) {
  const browser = stubBrowser();
  const { auth } = await loadPage(CONFIGURED);
  const { LEGAL_PAGES } = await import("@jovi/shared");
  // The switch as it ships; off only for the "not live" line.
  if (!areLive) (LEGAL_PAGES as { areLive: boolean }).areLive = false;
  await act(async () => {
    await auth.getWebAuth().sessionStore.start();
  });
  const Page = auth[name];
  act(() => root.render(<Page />));
  return browser;
}

const squeeze = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();
const links = (text: string) =>
  [...host.querySelectorAll<HTMLAnchorElement>("a")].filter(
    (one) => squeeze(one.textContent) === text,
  );
const linkFacts = (text: string) =>
  links(text).map((one) => [one.getAttribute("href"), one.getAttribute("target")]);
const button = (text: string) => {
  const one = [...host.querySelectorAll("button")].find((b) => squeeze(b.textContent) === text);
  if (!one) throw new Error(`No "${text}" button on the page`);
  return one;
};
const isAfter = (later: Element | undefined, earlier: Element) =>
  Boolean(later && earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
function expectBottomLinks() {
  expect(linkFacts("Privacy")).toEqual([["/privacy", "_blank"]]);
  expect(linkFacts("Terms")).toEqual([["/terms", "_blank"]]);
  const form = host.querySelector("form") as Element;
  expect(isAfter(links("Privacy")[0], form)).toBe(true);
  expect(isAfter(links("Terms")[0], form)).toBe(true);
}

describe("Privacy and Terms on the auth pages (B325)", () => {
  it.each(["LogInPage", "CreateAccountPage"] as const)(
    'Given the web\'s %s, then "Privacy" and "Terms" at the bottom open the pages in a new tab',
    async (name) => {
      await open(name);

      expectBottomLinks();
    },
  );

  it('Given the web\'s reset pages, then "Privacy" and "Terms" at the bottom open the pages in a new tab', async () => {
    await open("LogInPage");

    act(() => button("Forgot password?").click());

    expect(host.querySelector('input[type="password"]')).toBeNull();
    expectBottomLinks();
  });

  it("Given web create account, then the line that you agree to the Terms of Service and Privacy Policy shows under the button, with both links, and typed text stays when one is pressed", async () => {
    const { fetch } = await open("CreateAccountPage");
    const name = host.querySelector<HTMLInputElement>('input[autocomplete="name"]');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    act(() => {
      setValue?.call(name, "Maria Lopez");
      name?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const asked = fetch.mock.calls.length;

    const [terms] = links("Terms of Service");
    const [privacy] = links("Privacy Policy");
    await act(async () => {
      terms?.click();
      privacy?.click();
    });

    expect(squeeze(host.textContent)).toContain(AGREE);
    expect(linkFacts("Terms of Service")).toEqual([["/terms", "_blank"]]);
    expect(linkFacts("Privacy Policy")).toEqual([["/privacy", "_blank"]]);
    expect(isAfter(terms, host.querySelector('button[type="submit"]') as Element)).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input[autocomplete="name"]')?.value).toBe(
      "Maria Lopez",
    );
    expect(fetch.mock.calls).toHaveLength(asked);
  });

  it("Given the pages are not live, then no sentence and no link shows", async () => {
    await open("CreateAccountPage");
    const whenLive = squeeze(host.textContent);
    act(() => root.render(null));

    await open("CreateAccountPage", false);

    // The guard means something only when the words are there otherwise.
    expect(whenLive).toContain(AGREE);
    expect(squeeze(host.textContent)).toContain("Create");
    expect(squeeze(host.textContent)).not.toMatch(/terms|privacy/i);
    expect(host.querySelector('a[href="/terms"], a[href="/privacy"]')).toBeNull();
  });
});
