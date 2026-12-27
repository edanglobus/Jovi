// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages. The two pages in the web's real router
// and guard, on a stubbed fetch (no network). Assumed: `LEGAL_PAGES` and `LEGAL_DETAILS` in
// @jovi/shared are plain objects read when a page is drawn, so a test can set them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type BusinessActions, PRODUCT_NAME } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONFIGURED,
  loadPage,
  OWNER,
  STAY_LOGGED_IN,
  stubBrowser,
  TECH,
} from "../../../test/auth.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 20_000 });

const SUPPORT = "support@example.com";
const WITH_SUPPORT = { ...CONFIGURED, EXPO_PUBLIC_SUPPORT_EMAIL: SUPPORT };
const NO_BUSINESS = {};
const PATHS = ["/terms", "/privacy"] as const;
type Path = (typeof PATHS)[number];
const TITLE = { "/terms": "Terms of Service", "/privacy": "Privacy Policy" };
const UPDATED = { "/terms": "December 23, 2026", "/privacy": "December 26, 2026" };
const OTHER = { "/terms": "/privacy", "/privacy": "/terms" } as const;
/** Every section of text.md, without the ones that wait for a setting. */
const SECTIONS = {
  "/privacy": [
    `If you are a customer of a business that uses ${PRODUCT_NAME}`,
    "What we keep",
    "Location",
    "What we use it for",
    "Who can see it",
    "How long we keep it",
    "Delete your data",
    "Your rights, in California and everywhere",
    "Emails",
    "Cookies and what your browser keeps",
    "Keeping it safe",
    "Children",
    "Changes",
    "Contact",
  ],
  "/terms": [
    `What ${PRODUCT_NAME} does`,
    "Your account",
    "If you run a business",
    "Money",
    "Price",
    "Your data",
    "Please don't",
    "When things stop",
    "No promises, and limits",
    "Changes",
    "Contact",
  ],
};

interface Details {
  companyName: string | null;
  postalAddress: string | null;
  governingState: string | null;
}
const COMPANY = "Example Apps LLC";
const POSTAL = "1 Main St, Austin, TX 78701";
const NOT_SET: Details = { companyName: null, postalAddress: null, governingState: null };

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.title = "";
  vi.doUnmock("@jovi/shared");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface Given {
  config?: Record<string, string>;
  details?: Partial<Details>;
  /** Whose session the browser remembers; none: no one is logged in. */
  businesses?: BusinessActions;
  /** The session is still being read. */
  isLoading?: boolean;
}

/** Opens the web at a path, as a fresh page load. */
async function open(path: Path, given: Given = {}) {
  const { businesses } = given;
  const browser = stubBrowser(businesses ? { businesses, webSession: { refresh: 200 } } : {});
  const { auth } = await loadPage(given.config ?? (businesses ? STAY_LOGGED_IN : CONFIGURED));
  const shared = (await import("@jovi/shared")) as unknown as { LEGAL_DETAILS?: Details };
  if (given.details) {
    if (!shared.LEGAL_DETAILS) throw new Error("@jovi/shared has no LEGAL_DETAILS");
    Object.assign(shared.LEGAL_DETAILS, NOT_SET, given.details);
  }
  const { routeTree } = await import("../../router");
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const { authClient, sessionStore } = auth.getWebAuth();
  if (given.isLoading) {
    vi.spyOn(authClient, "getSession").mockReturnValue(new Promise(() => undefined));
    vi.spyOn(authClient, "onSessionChange").mockReturnValue(() => undefined);
  } else {
    await act(async () => {
      await sessionStore.start();
    });
  }
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  // The page's own file loads after the first draw; without a page this ends at once.
  await act(async () => {
    await router.load();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const page = () => auth.pageFor(sessionStore.state());
  return { ...browser, router, page };
}

const squeeze = (value: string | null | undefined) =>
  (value ?? "").replaceAll("\u2019", "'").replace(/\s+/g, " ").trim();
const words = () => squeeze(host.textContent);
const all = (selector: string) =>
  [...host.querySelectorAll(selector)].map((one) => squeeze(one.textContent));
/** Fails when the page itself did not open, so a "does not show" can't pass on another page. */
const expectPage = (path: Path) => expect(all("h1")).toEqual([TITLE[path]]);
/** The words from the Contact heading on. */
const contact = () => words().slice(words().lastIndexOf("Contact"));

describe("the pages (B325)", () => {
  it.each(PATHS)(
    "Given no one is logged in, when `%s` opens, then the page shows with no sidebar and no log in, and nothing is asked of the API",
    async (path) => {
      const { apiCalls, router, page } = await open(path);

      expectPage(path);
      expect(page()).toBe("log_in");
      expect(router.state.location.pathname).toBe(path);
      expect(host.querySelector('aside, a[href="/jobs"], input')).toBeNull();
      expect(apiCalls()).toEqual([]);
    },
  );

  it.each(PATHS)(
    'Given `%s`, then it has one h1, "Last updated" with its day and every section of its text as an h2, and the browser tab names the page',
    async (path) => {
      await open(path);

      expectPage(path);
      expect(words()).toContain(`Last updated: ${UPDATED[path]}`);
      expect(all("h2")).toEqual(SECTIONS[path]);
      expect(document.title).toBe(`${TITLE[path]} · ${PRODUCT_NAME}`);
    },
  );

  it.each(PATHS)("Given `%s`, then its foot links to the other one", async (path) => {
    await open(path);

    expectPage(path);
    const links = [...host.querySelectorAll<HTMLAnchorElement>(`a[href="${OTHER[path]}"]`)];
    const foot = links.at(-1);
    const lastHeading = [...host.querySelectorAll("h2")].at(-1);
    expect(foot).toBeDefined();
    expect(
      (lastHeading as Element).compareDocumentPosition(foot as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // Real pixels are looked at by hand (tasks.md 8): happy-dom has no layout.
  it.each(PATHS)(
    "Given `%s`, then lines stay in a column of 680 px at most and long words break",
    async (path) => {
      await open(path);

      expectPage(path);
      const around: string[] = [];
      for (let up: Element | null = host.querySelector("h2"); up; up = up.parentElement) {
        around.push(...up.classList);
      }
      expect(around).toContain("max-w-[680px]");
      expect(around.join(" ")).toMatch(/\b(wrap-(anywhere|break-word)|break-words)\b/);
    },
  );
});

describe("the words (B325)", () => {
  it.each(PATHS)(
    'Given `%s`, then the product\'s name comes from `PRODUCT_NAME`, and no text says "Jovi", names a trade or holds an unfilled `{...}`',
    async (path) => {
      vi.doMock("@jovi/shared", async (importOriginal) => ({
        ...(await importOriginal<typeof import("@jovi/shared")>()),
        PRODUCT_NAME: "Other Name",
      }));

      await open(path);

      expectPage(path);
      expect(words()).toContain("Other Name");
      expect(words()).not.toContain(PRODUCT_NAME);
      expect(words()).not.toMatch(/jovi|locksmith|\blocks?\b|rekey|plumb|electric|hvac/i);
      expect(words()).not.toMatch(/[{}]|\[if set|\[not set/);
    },
  );

  it.each(PATHS)(
    'Given `LEGAL_DETAILS` is all null, then `%s` shows no company, postal address, "Law" section, empty line or placeholder',
    async (path) => {
      await open(path, { details: NOT_SET });

      expectPage(path);
      expect(words()).toContain(`"We" on this page means the people who run ${PRODUCT_NAME}.`);
      expect(words()).not.toMatch(/is run by|Mail:|The law of|\bnull\b|undefined/);
      expect(all("h2")).not.toContain("Law");
      expect(all("main p, main li, main h2").filter((line) => line === "")).toEqual([]);
    },
  );

  it.each(PATHS)(
    "Given a company name, a postal address and a state are set, then `%s` names the company and shows the address in Contact, and Terms has the Law section",
    async (path) => {
      await open(path, {
        details: { companyName: COMPANY, postalAddress: POSTAL, governingState: "Texas" },
      });

      expectPage(path);
      expect(words()).toContain(`${PRODUCT_NAME} is run by ${COMPANY}.`);
      expect(words()).not.toContain("the people who run");
      expect(contact()).toContain(`Mail: ${COMPANY}, ${POSTAL}`);
      expect(all("h2").includes("Law")).toBe(path === "/terms");
      expect(words().includes("The law of Texas applies")).toBe(path === "/terms");
    },
  );

  it.each(PATHS)(
    "Given a postal address with no company name, then the address does not show on `%s`",
    async (path) => {
      await open(path, { details: { postalAddress: POSTAL } });

      expectPage(path);
      expect(words()).not.toContain(POSTAL);
      expect(words()).not.toContain("Mail:");
    },
  );

  it.each(PATHS)(
    "Given a support address in the config, then Contact on `%s` is a `mailto:` link to it; without one, it says to use Send feedback in Help",
    async (path) => {
      await open(path, { config: WITH_SUPPORT });
      expectPage(path);
      const mail = host.querySelector(`a[href="mailto:${SUPPORT}"]`)?.textContent;
      const withAddress = contact();
      act(() => root.render(null));

      await open(path);

      expect(mail).toContain(SUPPORT);
      expect(withAddress).not.toContain("Send feedback");
      expectPage(path);
      expect(host.querySelector('a[href^="mailto:"]')).toBeNull();
      expect(contact()).toMatch(/Help.*Send feedback/);
    },
  );
});

describe("the facts (B325)", () => {
  const repo = join(import.meta.dirname, "../../../../..");
  const read = (path: string) => readFileSync(join(repo, path), "utf8");

  // Every adapter file and the company that gets data through it; null: it runs on our own servers
  // or is a helper. A new file fails here until it is added, and the text names its company.
  const COMPANY_OF: Record<string, string | null> = {
    "auth-session/supabase": "Supabase",
    "email/resend": "Resend",
    "leaked-passwords/pwned-passwords": "Have I Been Pwned",
    "maps/counted": null,
    "maps/countries": null,
    "maps/google": "Google Maps",
    "pdf/any-script": null,
    "pdf/few-colors": null,
    "pdf/fonts": null,
    "pdf/pdfkit": null,
    "pdf/picture": null,
    "push/expo": "Expo",
    "push/expo-receipts": "Expo",
    "push/words": null,
    "spreadsheet/cell-format": null,
    "spreadsheet/csv": null,
    "spreadsheet/exceljs": null,
    "spreadsheet/read-file": null,
    "spreadsheet/refused": null,
    "spreadsheet/unzip": null,
    "spreadsheet/xlsx": null,
    "storage/signed": null,
    "storage/supabase": "Supabase",
  };
  const NOT_ADAPTERS = /^(index|port|fake|unavailable)\.ts$|\.test\.ts$/;

  it("Given every vendor adapter in `apps/api/src/integrations`, then the Privacy Policy names its company; a new adapter fails until the text names it", async () => {
    const folder = join(repo, "apps/api/src/integrations");
    const adapters = readdirSync(folder, { withFileTypes: true })
      .filter((port) => port.isDirectory())
      .flatMap((port) =>
        readdirSync(join(folder, port.name))
          .filter((file) => file.endsWith(".ts") && !NOT_ADAPTERS.test(file))
          .map((file) => `${port.name}/${file.slice(0, -3)}`),
      );

    await open("/privacy");

    expect(adapters.sort()).toEqual(Object.keys(COMPANY_OF).sort());
    expectPage("/privacy");
    const companies = [...new Set(Object.values(COMPANY_OF).filter((one) => one !== null))];
    expect(companies.filter((one) => !words().includes(one))).toEqual([]);
  });

  it("Given the backup days in Terraform, then the 90 days and 7 years in the Privacy Policy hold", async () => {
    const variables = read("infra/terraform/modules/backup/variables.tf");
    const keepDays = variables.match(/variable "keep_days" \{[\s\S]*?\n\}/)?.[0] ?? "";
    const days = (name: string) =>
      Number(keepDays.match(new RegExp(`^\\s*${name}\\s*=\\s*(\\d+)`, "m"))?.[1]);
    const goneFiles = Number(
      variables.match(/variable "keep_gone_files_days" \{[\s\S]*?default\s*=\s*(\d+)/)?.[1],
    );
    const softDelete =
      Number(
        read("infra/terraform/modules/backup/main.tf").match(
          /retention_duration_seconds\s*=\s*(\d+)/,
        )?.[1],
      ) / 86_400;

    await open("/privacy");

    expectPage("/privacy");
    const maxDays = Number(words().match(/leaves our backups within (\d+) days/)?.[1]);
    const years = Number(words().match(/one copy a month for (\d+) years/)?.[1]);
    expect([maxDays, years, softDelete]).toEqual([90, 7, 7]);
    for (const kept of [days("daily"), days("release"), goneFiles]) {
      expect(kept + softDelete).toBeLessThanOrEqual(maxDays);
    }
    expect(days("monthly")).toBe(years * 365);
    // The module's own numbers are the ones in use.
    expect(read("infra/terraform/stack/main.tf")).not.toMatch(/keep_days|keep_gone_files_days/);
  });
});

// Spec: agent-os/specs/2026-12-26-2200-faster-on-my-way
it("Given the Privacy page, then it says location is off until the business turns it on, and the place of On my way can be from up to 15 seconds before the tap", async () => {
  await open("/privacy");

  expect(words()).toContain(
    "For On my way it can be where the phone was up to 15 seconds before the tap.",
  );
  // B802, spec 2026-12-26-2300-location-per-tech
  expect(words()).toContain("Location is off until the business turns it on for a tech.");
});

describe("permissions (B325)", () => {
  it.each([
    ["an owner", OWNER, "owner"],
    ["a tech with no owner business", TECH, "use_phone_app"],
    ["a person with no business yet", NO_BUSINESS, "set_up"],
  ] as const)(
    "Given %s is logged in, when they open `/terms` or `/privacy`, then the page shows, not the app, setup or the phone app page",
    async (_, businesses, expected) => {
      for (const path of PATHS) {
        const { page, router } = await open(path, { businesses });

        expect(page()).toBe(expected);
        expect(router.state.location.pathname).toBe(path);
        expectPage(path);
        expect(host.querySelector('aside, a[href="/jobs"], input')).toBeNull();
        act(() => root.render(null));
      }
    },
  );

  it.each(PATHS)("Given the session is still loading, then `%s` shows at once", async (path) => {
    const { page } = await open(path, { isLoading: true });

    expect(page()).toBe("loading");
    expectPage(path);
  });
});

// B722. Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
describe("the Privacy Policy and customer replies (B722)", () => {
  it("Given the Privacy Policy, then it says that customer emails carry the owner's login email, so the customer can see it, and replies go there, that Resend gets it, and that estimates are emailed too", async () => {
    await open("/privacy");

    expect(words()).toContain(
      "These emails carry the email the business's owner logs in with, so the customer can see it. Replies go there.",
    );
    expect(words()).toContain(
      "sends our emails, so it gets the email address, the owner's email for replies, and what the email says, with an invoice's PDF",
    );
    const emails = words().slice(words().indexOf("to email its customers"));
    expect(emails.slice(0, emails.indexOf("They go only"))).toContain("estimate");
    const still = words().slice(words().indexOf("Receipts"));
    expect(still.slice(0, still.indexOf("still come"))).toContain("estimate");
  });
});
