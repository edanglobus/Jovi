// Spec: agent-os/specs/2026-12-21-0026-web-big-export-queue (B303, Notifications panel and
// Permissions WQ26). The shell's toolbar bell opens the Notifications panel; `export_ready` rows
// read their export with `getExport` and download through a short-lived link. Design 254:12789,
// 161:8593. No network: getApi is a fake, the signed in person is a fake, timers are fake.
// Assumed markup: the bell is a button with aria-label="Notifications" and aria-expanded; the
// open panel is role="dialog" named "Notifications"; each row is an <li>; an unread row holds an
// element with aria-label="Unread"; a row's buttons are <button>s reading their words.
import type { ListedNotification } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const EXPORT_1 = "0193b6a0-7c00-7000-8000-0000000000e1";
const EXPORT_2 = "0193b6a0-7c00-7000-8000-0000000000e2";
const EXPORT_3 = "0193b6a0-7c00-7000-8000-0000000000e3";
const NOTE_1 = "0193b6a0-7c00-7000-8000-0000000000a1";
const NOTE_2 = "0193b6a0-7c00-7000-8000-0000000000a2";
const NOTE_3 = "0193b6a0-7c00-7000-8000-0000000000a3";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";
const FILE_URL = "https://files.test/exports/e1.xlsx?token=short";
const NOW = "2026-12-21T18:00:00.000Z";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };
type Input = Record<string, Record<string, unknown>>;
type State = "building" | "ready" | "failed" | "expired";

const api = vi.hoisted(() => ({
  listed: [] as Record<string, unknown>[],
  exportsAsked: [] as { exportId: string; businessId: string }[],
  read: [] as string[],
  markRead: (): unknown => ({ ok: true, value: { notification: {} } }),
  list: (): unknown => undefined,
  getExport: (_exportId: string, _businessId: string): unknown => undefined,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Input) => {
      if (route.id === "listNotifications") {
        api.listed.push(input?.query ?? {});
        return api.list();
      }
      if (route.id === "getExport") {
        const exportId = String(input.params?.exportId);
        const businessId = String(input.query?.businessId);
        api.exportsAsked.push({ exportId, businessId });
        return api.getExport(exportId, businessId);
      }
      if (route.id === "readNotification") {
        api.read.push(String(input.params?.notificationId));
        return api.markRead();
      }
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: OWNER, [B]: OWNER }),
  getWebAuth: () => ({ liveJobs: undefined }),
}));

const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

const row = (parts: Partial<ListedNotification>): ListedNotification => ({
  id: NOTE_1,
  businessId: A,
  category: "export_ready",
  jobId: null,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Locksmith",
  jobTitle: null,
  jobNumber: null,
  amountCents: null,
  exportId: EXPORT_1,
  addedJob: null,
  ...parts,
});

const page = (items: ListedNotification[]) => (): Answer => ({
  ok: true,
  value: { items, nextCursor: null },
});

/** `getExport`'s answer for an export in `state`, 2,480 jobs, kept until Dec 28. */
const exportIn =
  (state: State) =>
  (exportId: string, businessId: string): Answer => ({
    ok: true,
    value: {
      export: {
        id: exportId,
        businessId,
        state,
        jobs: 2480,
        createdAt: "2026-12-21T17:50:00.000Z",
        readyAt: state === "ready" || state === "expired" ? "2026-12-21T17:55:00.000Z" : null,
        expiresAt: state === "ready" ? "2026-12-28T17:55:00.000Z" : null,
      },
      link: state === "ready" ? { url: FILE_URL, expiresAt: "2026-12-21T18:05:00.000Z" } : null,
    },
  });

const failed = (code: string): Answer => ({ ok: false, error: { code } });

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let clicks: { href: string | null; hidden: boolean }[] = [];

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function mount() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={{ [A]: OWNER, [B]: OWNER } as never}>
          <p data-testid="page">The page</p>
        </AppShell>
      </QueryClientProvider>,
    );
  });
  // The panel comes in its own file, so a slow machine must wait for it.
  await act(() => vi.dynamicImportSettled());
  await settle();
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const bell = () =>
  document.querySelector<HTMLButtonElement>('button[aria-label="Notifications"]') ?? undefined;
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]') ?? undefined;
const rows = () => [...(panel()?.querySelectorAll<HTMLElement>("li") ?? [])];
const rowWith = (text: string) => rows().find((one) => words(one).includes(text));
const buttonIn = (scope: Element | undefined, name: string) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

/** Mounts the shell and opens the panel with the bell. */
async function openPanel() {
  await mount();
  await press(bell());
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  api.listed.length = 0;
  api.exportsAsked.length = 0;
  api.read.length = 0;
  api.markRead = () => ({ ok: true, value: { notification: {} } });
  api.list = page([row({})]);
  api.getExport = exportIn("ready");
  clicks = [];
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => true);
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicks.push({
      href: this.getAttribute("href"),
      hidden: !this.isConnected || this.style.display === "none" || this.hidden === true,
    });
  });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("notifications panel", () => {
  // B435. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (the row's own words: B438)
  it("Given a job_added notification, when the panel opens, then its row says a tech added a job", async () => {
    api.list = page([
      row({ id: NOTE_1, category: "job_added", exportId: null, jobId: JOB, jobTitle: "Rekey" }),
    ]);
    await mount();

    await press(bell());

    expect(rows()[0]?.textContent).toContain("A tech added a job");
    expect(rows()[0]?.textContent).toContain("Rekey");
  });

  // B451. Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
  it('Given an `invoice_email_failed` notice, when the web panel opens, then its row says "An invoice didn\'t reach the customer" and the job type', async () => {
    api.list = page([
      row({
        id: NOTE_1,
        category: "invoice_email_failed",
        exportId: null,
        jobId: JOB,
        jobTitle: "Rekey",
      }),
    ]);
    await mount();

    await press(bell());

    expect(rows()[0]?.textContent).toContain("An invoice didn't reach the customer");
    expect(rows()[0]?.textContent).toContain("Rekey");
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it('Given an `estimate_email_failed` notice, when it shows on the web, then its row says "An estimate didn\'t reach the customer" and the job type', async () => {
    api.list = page([
      row({
        id: NOTE_1,
        category: "estimate_email_failed",
        exportId: null,
        jobId: JOB,
        jobTitle: "Rekey",
      }),
    ]);
    await mount();

    await press(bell());

    expect(rows()[0]?.textContent).toContain("An estimate didn't reach the customer");
    expect(rows()[0]?.textContent).toContain("Rekey");
  });

  it("WQ16. Given the shell, when the owner presses the bell in the toolbar, then the Notifications panel opens (`aria-expanded` true) and lists the first page of `listNotifications`; Escape or a click outside closes it", async () => {
    api.list = page([
      row({ id: NOTE_1, exportId: EXPORT_1 }),
      row({ id: NOTE_2, category: "job_taken", exportId: null, jobId: JOB, jobTitle: "Lockout" }),
    ]);
    await mount();
    const closed = bell()?.getAttribute("aria-expanded");

    await press(bell());
    const opened = { expanded: bell()?.getAttribute("aria-expanded"), rows: rows().length };
    await act(async () => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await settle();
    const afterEscape = { panel: panel(), expanded: bell()?.getAttribute("aria-expanded") };
    await press(bell());
    const outside = document.querySelector<HTMLElement>('[data-testid="page"]');
    await act(async () => {
      for (const type of ["pointerdown", "mousedown", "mouseup", "click"]) {
        outside?.dispatchEvent(new MouseEvent(type, { bubbles: true }));
      }
    });
    await settle();

    expect(closed).toBe("false");
    expect(opened.expanded).toBe("true");
    expect(api.listed.length).toBeGreaterThan(0);
    expect(api.listed[0]).not.toHaveProperty("cursor");
    expect(opened.rows).toBe(2);
    expect(afterEscape.panel).toBeUndefined();
    expect(afterEscape.expanded).toBe("false");
    expect(panel()).toBeUndefined();
    expect(bell()?.getAttribute("aria-expanded")).toBe("false");
  });

  it('WQ17. Given an `export_ready` row whose export is `ready` with 2,480 jobs and `expiresAt` Dec 28, when the panel shows, then the row reads "Your Excel file is ready", "2,480 jobs, ready until Dec 28", its time ("Now", "2 h", "Dec 12"), an unread dot when `readAt` is null, and a Download button', async () => {
    api.list = page([
      row({ id: NOTE_1, exportId: EXPORT_1, createdAt: NOW }),
      row({ id: NOTE_2, exportId: EXPORT_2, createdAt: "2026-12-21T16:00:00.000Z" }),
      row({
        id: NOTE_3,
        exportId: EXPORT_3,
        createdAt: "2026-12-12T18:00:00.000Z",
        readAt: "2026-12-12T19:00:00.000Z",
      }),
    ]);

    await openPanel();

    const [now, twoHours, december] = rows();
    for (const one of [now, twoHours, december]) {
      expect(words(one)).toContain("Your Excel file is ready");
      expect(words(one)).toContain("2,480 jobs, ready until Dec 28");
      expect(buttonIn(one, "Download")).toBeDefined();
    }
    expect(words(now)).toContain("Now");
    expect(words(twoHours)).toContain("2 h");
    expect(words(december)).toContain("Dec 12");
    expect(now?.querySelector('[aria-label="Unread"]')).not.toBeNull();
    expect(december?.querySelector('[aria-label="Unread"]')).toBeNull();
  });

  // Spec: agent-os/specs/2026-12-27-2000-little-things (B3, B4)
  it("Given two new notices and one read, then the bell says 2 new before it is opened; Mark all read marks each of the two, and with nothing new both are gone", async () => {
    const old = row({ id: NOTE_3, readAt: "2026-12-12T19:00:00.000Z" });
    api.list = page([row({}), row({ id: NOTE_2 }), old]);
    await mount();
    const news = () => document.getElementById(bell()?.getAttribute("aria-describedby") ?? "none");
    const before = words(news());

    await press(bell());
    const readAll = buttonIn(panel(), "Mark all read");
    api.list = page([old]);
    await press(readAll);

    expect(before).toBe("2 new");
    expect(api.read).toHaveLength(2);
    expect(news()).toBeNull();
    expect(buttonIn(panel(), "Mark all read")).toBeUndefined();
  });

  it("WQ18. Given a ready row, when the owner presses Download, then `getExport` is asked again, the browser downloads `link.url` through a hidden link, and `readNotification` is sent for that row", async () => {
    await openPanel();
    const asked = api.exportsAsked.length;

    await press(buttonIn(rowWith("Your Excel file is ready"), "Download"));

    expect(asked).toBeGreaterThan(0);
    expect(api.exportsAsked.length).toBe(asked + 1);
    expect(api.exportsAsked.at(-1)).toEqual({ exportId: EXPORT_1, businessId: A });
    expect(clicks).toEqual([{ href: FILE_URL, hidden: true }]);
    expect(api.read).toEqual([NOTE_1]);
    expect(document.body.innerHTML).not.toContain(FILE_URL);
  });

  it("WQ19. Given Download's `getExport` answers 503 `storage_unavailable`, when shown, then the row says it couldn't get the file and Download stays on to try again", async () => {
    await openPanel();
    api.getExport = () => failed("storage_unavailable");

    await press(buttonIn(rowWith("Your Excel file is ready"), "Download"));

    const shown = rowWith("Your Excel file is ready");
    expect(words(shown)).toMatch(/couldn.t get the file/i);
    expect(buttonIn(shown, "Download")?.disabled).toBe(false);
    expect(clicks).toEqual([]);
  });

  it('WQ20. Given an `export_ready` row whose export is `expired`, when the panel shows, then it reads "Export expired" and "Files are kept 7 days" with no Download', async () => {
    api.getExport = exportIn("expired");

    await openPanel();

    const shown = rowWith("Export expired");
    expect(shown).toBeDefined();
    expect(words(shown)).toContain("Files are kept 7 days");
    expect(buttonIn(shown, "Download")).toBeUndefined();
  });

  it.each(["not_found", "permission_denied"])(
    'WQ21. Given `getExport` answers 404 or 403 (%s) for a row, when the panel shows, then the row reads "This file is no longer available" with no Download',
    async (code) => {
      api.getExport = () => failed(code);

      await openPanel();

      const shown = rowWith("This file is no longer available");
      expect(shown).toBeDefined();
      expect(buttonIn(shown, "Download")).toBeUndefined();
    },
  );

  // B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
  it('Given each kind on web, when its row shows, then it reads "The customer approved the estimate" or "The customer declined the estimate" with the job and business, and no amount', async () => {
    const about = { exportId: null, jobId: JOB, jobTitle: "Rekey" };
    api.list = page([
      row({ id: NOTE_1, category: "estimate_approved", ...about }),
      row({ id: NOTE_2, category: "estimate_declined", ...about }),
    ]);

    await openPanel();

    const [approved, declined] = rows().map(words);
    expect(approved).toContain("The customer approved the estimate");
    expect(declined).toContain("The customer declined the estimate");
    for (const shown of [approved, declined]) {
      expect(shown).toContain("Rekey");
      expect(shown).toContain("Rossi Locksmith");
      expect(shown).not.toContain("$");
    }
  });

  it("WQ22. Given a row of another category, when the panel shows, then it reads that category's title, its business or job line and its time, with no button", async () => {
    api.list = page([
      row({
        id: NOTE_2,
        category: "job_taken",
        exportId: null,
        jobId: JOB,
        jobTitle: "Lockout",
        createdAt: "2026-12-12T18:00:00.000Z",
      }),
    ]);

    await openPanel();

    const [shown] = rows();
    expect(words(shown)).toContain("A tech took the job");
    expect(words(shown)).toMatch(/Lockout|Rossi Locksmith/);
    expect(words(shown)).toContain("Dec 12");
    expect(shown?.querySelectorAll("button")).toHaveLength(0);
    expect(api.exportsAsked).toEqual([]);
  });

  it('WQ23. Given no notifications, when the panel opens, then it shows "No notifications yet"; given the list read fails, then an error with Try again', async () => {
    api.list = page([]);
    await openPanel();
    const empty = words(panel());
    act(() => root.unmount());
    root = createRoot(host);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    api.list = () => failed("internal");

    await openPanel();
    const asked = api.listed.length;
    await press(buttonIn(panel(), "Try again"));

    expect(empty).toContain("No notifications yet");
    expect(buttonIn(panel(), "Try again")).toBeDefined();
    expect(api.listed.length).toBeGreaterThan(asked);
  });
});

describe("notifications panel download edges", () => {
  it.each([
    ["expired", "Export expired"],
    ["ready", "This file is no longer available"],
  ] as const)(
    "WQ27. Given Download's `getExport` answers %s with no link, when shown, then the row reads %s with no Download and nothing downloads",
    async (state, title) => {
      await openPanel();
      api.getExport = (exportId, businessId) => {
        const answer = exportIn(state)(exportId, businessId) as {
          value: { export: Record<string, unknown>; link: unknown };
        };
        answer.value.link = null;
        return answer;
      };

      await press(buttonIn(rowWith("Your Excel file is ready"), "Download"));

      const shown = rowWith(title);
      expect(shown).toBeDefined();
      expect(buttonIn(shown, "Download")).toBeUndefined();
      expect(words(shown)).not.toMatch(/couldn.t get the file/i);
      expect(clicks).toEqual([]);
      expect(api.read).toEqual([]);
    },
  );

  it("WQ28. Given a download started and `readNotification` fails, then the failure is logged with a fixed message and the notification id only, and the row stays unread", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    api.markRead = () => failed("internal");
    await openPanel();

    await press(buttonIn(rowWith("Your Excel file is ready"), "Download"));

    expect(clicks).toEqual([{ href: FILE_URL, hidden: true }]);
    expect(warn).toHaveBeenCalledWith("notification mark read failed", { notificationId: NOTE_1 });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(FILE_URL);
    expect(
      rowWith("Your Excel file is ready")?.querySelector('[aria-label="Unread"]'),
    ).not.toBeNull();
  });

  it("WQ29. Given the row's export read and Download both fail, then \"We couldn't get the file\" shows once", async () => {
    api.getExport = () => failed("storage_unavailable");
    await openPanel();

    await press(buttonIn(rowWith("Your Excel file is ready"), "Download"));

    const shown = rowWith("Your Excel file is ready");
    expect(words(shown).match(/couldn.t get the file/gi)).toHaveLength(1);
    expect(buttonIn(shown, "Download")?.disabled).toBe(false);
  });
});

describe("notifications panel permissions", () => {
  it("WQ26. Given the panel, when an `export_ready` row's export is read, then the row's own businessId is sent; a 404 (another person's or business's export) shows \"no longer available\" and never a link", async () => {
    api.list = page([row({ id: NOTE_1, businessId: B, exportId: EXPORT_2 })]);
    api.getExport = () => failed("not_found");

    await openPanel();

    expect(api.exportsAsked.length).toBeGreaterThan(0);
    expect(api.exportsAsked.every((one) => one.exportId === EXPORT_2)).toBe(true);
    expect(api.exportsAsked.every((one) => one.businessId === B)).toBe(true);
    const shown = rowWith("This file is no longer available");
    expect(shown).toBeDefined();
    expect(shown?.querySelector("a[href]")).toBeNull();
    expect(buttonIn(shown, "Download")).toBeUndefined();
    expect(clicks).toEqual([]);
  });
});
