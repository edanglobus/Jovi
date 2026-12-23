// The browser's ways out of the invite form (B479): a new tab for WhatsApp, an `sms:` link for Messages
// and the clipboard. As in a real browser a tab opens only inside a press, and `noopener` gives the
// page no hold of it. No app imports. Never shipped.
import { vi } from "vitest";

export type FakeTab = {
  /** Where it was sent, "" while empty. */
  url: string;
  closed: boolean;
  opener: unknown;
  /** The opener at the moment it got its address. */
  openerThen: unknown;
};

export const browser = {
  tabs: [] as FakeTab[],
  /** `sms:` links that were followed. */
  texts: [] as string[],
  copied: [] as string[],
  blocksTabs: false,
  refusesCopy: false,
};

let inPress = false;
const startPress = () => {
  inPress = true;
  // Before anything the press itself waits for.
  queueMicrotask(() => {
    inPress = false;
  });
};

function openTab(address: string | URL = "", _name?: string, features = "") {
  if (browser.blocksTabs || !inPress) return null;
  const tab: FakeTab = { url: "", closed: false, opener: window, openerThen: undefined };
  const go = (to: string | URL) => {
    tab.url = String(to) === "about:blank" ? "" : String(to);
    if (tab.url) tab.openerThen = tab.opener;
  };
  const cut = /noopener|noreferrer/.test(features);
  if (cut) tab.opener = null;
  go(address);
  browser.tabs.push(tab);
  if (cut) return null;
  const location = {
    get href() {
      return tab.url || "about:blank";
    },
    set href(to: string) {
      go(to);
    },
    assign: go,
    replace: go,
  };
  return {
    get opener() {
      return tab.opener;
    },
    set opener(value: unknown) {
      tab.opener = value;
    },
    get closed() {
      return tab.closed;
    },
    get location() {
      return location as unknown;
    },
    set location(to: unknown) {
      go(String(to));
    },
    close() {
      tab.closed = true;
    },
  };
}

const press = HTMLElement.prototype.click;
// Also a link that is not on the page: its click never reaches the document.
function clickLink(this: HTMLAnchorElement) {
  const href = this.getAttribute("href") ?? "";
  if (href.startsWith("sms:")) browser.texts.push(href);
  if (this.isConnected) press.call(this);
}
const stay = (event: Event) => {
  if ((event.target as Element | null)?.closest?.("a")) event.preventDefault();
};

/** Call in `beforeEach`. */
export function stubWays() {
  Object.assign(browser, {
    tabs: [],
    texts: [],
    copied: [],
    blocksTabs: false,
    refusesCopy: false,
  });
  vi.spyOn(window, "open").mockImplementation(openTab as never);
  Object.defineProperty(HTMLAnchorElement.prototype, "click", {
    configurable: true,
    value: clickLink,
  });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        if (browser.refusesCopy) throw new DOMException("Not allowed", "NotAllowedError");
        browser.copied.push(text);
      },
    },
  });
  document.addEventListener("click", startPress, true);
  // A form sent by a press or Enter counts as one too.
  document.addEventListener("submit", startPress, true);
  document.addEventListener("click", stay);
}

/** Call in `afterEach`. */
export function clearWays() {
  vi.mocked(window.open).mockRestore();
  Reflect.deleteProperty(HTMLAnchorElement.prototype, "click");
  Reflect.deleteProperty(navigator, "clipboard");
  document.removeEventListener("click", startPress, true);
  document.removeEventListener("submit", startPress, true);
  document.removeEventListener("click", stay);
}

/** What a `sms:` link holds: `sms:+1...?&body=...`, as iPhone and Android both read it. */
export function readText(href: string | null | undefined) {
  const [, to, body] = /^sms:(\+\d+)\?&body=(.*)$/.exec(href ?? "") ?? [];
  return { to, body: decodeURIComponent(body ?? "") };
}
/** What a `wa.me` link holds. */
export function readWhatsApp(href: string | null | undefined) {
  const url = new URL(href || "about:blank");
  return {
    host: `${url.protocol}//${url.host}`,
    to: url.pathname.slice(1),
    body: url.searchParams.get("text"),
  };
}
