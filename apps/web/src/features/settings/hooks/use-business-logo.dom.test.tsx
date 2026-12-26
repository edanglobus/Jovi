// B148 acceptance (Web: the business logo, agent-os/specs/2026-12-21-0730-business-logo), on the Logo
// row of Settings, Business since B474 (agent-os/specs/2026-12-23-0013-web-settings-business, "Kept
// from the drawer"). The Settings page with its hooks in happy-dom. No network: getApi is a fake that
// answers by route id, and the PUT of the file to the signed Storage link goes through a fake fetch.
// Assumed markup: as test/settings-page.fake.tsx (a row is `role="group"` named by its title). The Logo
// row holds one `<input type="file">` (it may be hidden; Upload and Replace open it) and takes a
// dropped file. With a logo it shows an `<img>` with the read link, the file name, the size, Replace
// and Remove. The red line is a `role="alert"` in the row.
import type { BusinessDetails, BusinessLogo } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = ["business.manage", "team.manage", "job.view_all"] as const;
const OLD_LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const KB = 1024;
const MB = 1024 * 1024;
const UPLOAD_URL = "https://abc.supabase.co/storage/v1/object/upload/sign/logos/x?token=t";

type Input = {
  params?: { businessId: string; logoId?: string };
  body?: Record<string, unknown>;
};
type Result = { ok: true; value: unknown } | { ok: false; status?: number; error: unknown };

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      if (route.id === "getBusinessLogo") await heldRead;
      return api.answer(route.id, input);
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, readonly string[]>, run: 0 }));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  getWebAuth: () => ({ sessionRun: { current: () => auth.run } }),
}));

const business = (): BusinessDetails => ({
  id: A,
  name: "Bright Home Services",
  phone: "+12145550106",
  address: null,
  timeZone: "America/New_York",
  googlePlace: null,
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
});

const logoOf = (id: string, fileName: string, sizeBytes: number): BusinessLogo => ({
  id,
  fileName,
  mimeType: "image/png",
  sizeBytes,
  addedAt: "2026-12-21T14:00:00.000Z",
  url: `https://abc.supabase.co/storage/v1/object/sign/logos/${A}/${id}?token=read-${id}`,
  expiresAt: "2026-12-21T15:05:00.000Z",
});

/** The saved logo, as the API holds it: finish and remove change it. */
let savedLogo: BusinessLogo | null = null;
/** Started logos by id, with the file name and size the page sent. */
let started: Record<string, { fileName: string; sizeBytes: number }> = {};
/** What a route answers instead of the normal answer (a failure), by route id. */
let failing: Record<string, Result> = {};
/** A route that does its work and then answers this: the answer of a call that may have worked. */
let workedThen: Record<string, Result> = {};
/** While set, the logo read waits for it. */
let heldRead: Promise<void> | undefined;

function answer(route: string, input: unknown): Result {
  const failure = failing[route];
  if (failure) return failure;
  const lost = workedThen[route];
  if (!lost) return work(route, input);
  work(route, input);
  return lost;
}

function work(route: string, input: unknown): Result {
  const { params, body } = input as Input;
  if (route === "getBusinessDetails") return { ok: true, value: { business: business() } };
  if (route === "updateBusinessDetails") return { ok: true, value: { business: business() } };
  if (route === "getBusinessLogo") return { ok: true, value: { logo: savedLogo } };
  if (route === "startBusinessLogo") {
    const id = String(body?.id);
    started[id] = { fileName: String(body?.fileName), sizeBytes: Number(body?.sizeBytes) };
    return {
      ok: true,
      value: {
        logoId: id,
        upload: { url: UPLOAD_URL, method: "PUT", expiresAt: "2026-12-21T17:00:00.000Z" },
      },
    };
  }
  if (route === "finishBusinessLogo") {
    const id = String(params?.logoId);
    const one = started[id];
    if (!one) return { ok: false, status: 404, error: { code: "not_found", message: "x" } };
    savedLogo = logoOf(id, one.fileName, one.sizeBytes);
    return { ok: true, value: { logo: savedLogo } };
  }
  if (route === "removeBusinessLogo") {
    savedLogo = null;
    return { ok: true, value: undefined };
  }
  return { ok: false, status: 404, error: { code: "not_found", message: "not_found" } };
}

/** The fake fetch for the PUT to Storage; `hold` keeps it open until `release`. */
const storage: {
  puts: { url: string; method: string; body: unknown }[];
  status: number;
  hold: boolean;
  release: () => void;
} = { puts: [], status: 200, hold: false, release: () => undefined };

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The page reads which row to open from the address (B472).
  const router = createRouter({
    routeTree: createRootRoute({ component: SettingsPage }),
    history: createMemoryHistory({ initialEntries: ["/settings"] }),
  });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
/** A row by its title: a group named by `aria-label` or `aria-labelledby`. */
function row(name: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('[role="group"]')].find((one) => {
    const title = document.getElementById(one.getAttribute("aria-labelledby") ?? "");
    return (title ? words(title) : one.getAttribute("aria-label")) === name;
  });
  if (!found) throw new Error(`no ${name} row`);
  return found;
}
const named = (scope: ParentNode | null | undefined, name: string) =>
  [...(scope?.querySelectorAll("button, a") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  ) as HTMLButtonElement | undefined;
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);
const routesCalled = () => api.calls.map((call) => call.route);

const logoRow = () => row("Logo");
/** The red line in the row, "" when there is none. */
const redLine = () => words(logoRow().querySelector('[role="alert"]'));
const shownImage = () => logoRow().querySelector("img");
/** The logo in the preview, which holds the example's $300 (hidden from screen readers). */
const previewImage = () =>
  [...document.querySelectorAll('[aria-hidden="true"]')]
    .find((one) => words(one).includes("$300"))
    ?.querySelector("img");

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

/** Picks a file in the Logo row's file input, as the browser does after a click. */
async function pick(file: File) {
  const input = logoRow().querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input in the Logo row");
  act(() => {
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

async function drop(file: File) {
  const event = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), {
    dataTransfer: { files: [file] },
  });
  act(() => void logoRow().dispatchEvent(event));
  await settle();
  return event;
}

const nameField = () => row("Name").querySelector("input");
async function typeName(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(nameField(), text);
    nameField()?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const png = (name: string, size: number) =>
  new File([new Uint8Array(size)], name, { type: "image/png" });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
  api.calls.length = 0;
  api.answer = answer;
  savedLogo = null;
  started = {};
  failing = {};
  workedThen = {};
  heldRead = undefined;
  storage.puts = [];
  storage.status = 200;
  storage.hold = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url instanceof Request ? url.url : url);
      if (target !== UPLOAD_URL) throw new Error(`unexpected fetch ${target}`);
      storage.puts.push({ url: target, method: String(init?.method), body: init?.body });
      if (storage.hold) {
        await new Promise<void>((done) => {
          storage.release = done;
        });
      }
      return new Response(null, { status: storage.status });
    }),
  );
  auth.businesses = { [A]: OWNER };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Logo row (B148)", () => {
  it('Given no logo, then the initials, Upload and "PNG or JPG, up to 2 MB" show', async () => {
    await show();

    expect(words(logoRow())).toContain("BH");
    expect(words(logoRow())).toContain("Your initials, until you add a logo");
    expect(words(logoRow())).toContain("PNG or JPG, up to 2 MB");
    expect(named(logoRow(), "Upload")).toBeDefined();
    expect(shownImage()).toBeNull();
    expect(named(logoRow(), "Remove")).toBeUndefined();
    expect(callsOf("getBusinessLogo")).toEqual([{ params: { businessId: A } }]);
  });

  it("Given the logo read fails, then the row says so and never shows the initials as if there were no logo", async () => {
    failing.getBusinessLogo = {
      ok: false,
      status: 503,
      error: { code: "database_busy", message: "database_busy" },
    };

    await show();

    expect(words(logoRow())).toContain("The logo couldn't load.");
    expect(words(logoRow())).not.toContain("Your initials, until you add a logo");
  });

  it('Given the business has a logo, when the Logo row shows, then it has the image, the file name, the size ("84 KB"), Replace and Remove', async () => {
    savedLogo = logoOf(OLD_LOGO, "bright-home-logo.png", 84 * KB);
    await show();

    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
    expect(words(logoRow())).toContain("bright-home-logo.png");
    expect(words(logoRow())).toContain("84 KB");
    expect(named(logoRow(), "Replace")).toBeDefined();
    expect(named(logoRow(), "Remove")).toBeDefined();
    expect(named(logoRow(), "Upload")).toBeUndefined();
  });

  it("Given no logo, when the owner picks an 84 KB PNG, then the page starts the logo, PUTs the file to the upload link, finishes it, and the row shows the new logo with Replace and Remove", async () => {
    await show();
    const file = png("bright-home-logo.png", 84 * KB);

    await pick(file);

    const [start] = callsOf("startBusinessLogo");
    expect(start).toEqual({
      params: { businessId: A },
      body: {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        fileName: "bright-home-logo.png",
        mimeType: "image/png",
        sizeBytes: 84 * KB,
      },
    });
    expect(storage.puts).toEqual([{ url: UPLOAD_URL, method: "PUT", body: file }]);
    expect(callsOf("finishBusinessLogo")).toEqual([
      { params: { businessId: A, logoId: start?.body?.id } },
    ]);
    const order = routesCalled().filter((route) => route.includes("Logo"));
    expect(order.indexOf("startBusinessLogo")).toBeLessThan(order.indexOf("finishBusinessLogo"));
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo?.url);
    expect(words(logoRow())).toContain("bright-home-logo.png");
    expect(words(logoRow())).toContain("84 KB");
    expect(named(logoRow(), "Replace")).toBeDefined();
    expect(named(logoRow(), "Remove")).toBeDefined();
  });

  it('Given an upload is running, when the row shows, then it says "Uploading..." and Replace and Remove are off', async () => {
    savedLogo = logoOf(OLD_LOGO, "bright-home-logo.png", 84 * KB);
    storage.hold = true;
    await show();

    await pick(png("new-logo.png", 90 * KB));

    expect(words(logoRow())).toContain("Uploading...");
    expect(named(logoRow(), "Replace")?.disabled).toBe(true);
    expect(named(logoRow(), "Remove")?.disabled).toBe(true);
    storage.release();
    await settle();
    expect(words(logoRow())).not.toContain("Uploading...");
  });

  // B696: agent-os/specs/2026-12-26-1140-upload-time-limits (Uploads)
  it("Given a logo whose upload never ends, when its limit is over, then the web says it wasn't sent, the button is on again and the request is stopped", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    storage.hold = true;
    await show();
    await pick(png("new-logo.png", 80_000));
    const signal = vi.mocked(fetch).mock.calls[0]?.[1]?.signal;

    // 35 s and 10 s more for 80,000 bytes.
    await act(() => vi.advanceTimersByTimeAsync(44_000));
    expect(words(logoRow())).toContain("Uploading...");
    expect(signal?.aborted).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(redLine()).toBe("The logo did not upload. Try again.");
    expect(named(logoRow(), "Replace")?.disabled).toBe(false);
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
    expect(signal?.aborted).toBe(true);
    // The file lands after all: it is still not finished.
    storage.release();
    await settle();
    expect(callsOf("finishBusinessLogo")).toEqual([]);
  });

  it("Given a slow logo upload that ends just inside its limit, when it lands, then the logo is saved", async () => {
    storage.hold = true;
    await show();
    await pick(png("new-logo.png", 80_000));

    await act(() => vi.advanceTimersByTimeAsync(44_000));
    storage.release();
    await settle();

    expect(words(logoRow())).toContain("new-logo.png");
    expect(redLine()).toBe("");
  });

  // B390: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (Answers still on their way)
  it("Given a logo file on its way to Storage, when the session ends before it is stored, then the finish is not sent in the next person's name", async () => {
    storage.hold = true;
    await show();
    await pick(png("new-logo.png", 90 * KB));

    auth.run += 1;
    storage.release();
    await settle();

    expect(storage.puts).toHaveLength(1);
    expect(callsOf("finishBusinessLogo")).toEqual([]);
  });

  it('Given a logo, when the owner picks a 6.4 MB PNG named bright-home-logo.png, then no request is sent, the red line says "bright-home-logo.png is 6.4 MB. Pick a PNG or JPG under 2 MB." and the old logo stays', async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    const callsBefore = api.calls.length;

    await pick(png("bright-home-logo.png", Math.round(6.4 * MB)));

    expect(api.calls.slice(callsBefore)).toEqual([]);
    expect(storage.puts).toEqual([]);
    expect(redLine()).toContain("bright-home-logo.png is 6.4 MB. Pick a PNG or JPG under 2 MB.");
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it('Given a logo, when the owner picks logo.gif, then no request is sent, the red line says "logo.gif is not a PNG or JPG. Pick a PNG or JPG under 2 MB." and the old logo stays', async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    const callsBefore = api.calls.length;

    await pick(new File([new Uint8Array(20 * KB)], "logo.gif", { type: "image/gif" }));

    expect(api.calls.slice(callsBefore)).toEqual([]);
    expect(storage.puts).toEqual([]);
    expect(redLine()).toContain("logo.gif is not a PNG or JPG. Pick a PNG or JPG under 2 MB.");
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it("Given the API answers 400 to the start, when the owner picks a file, then the row shows the red line and the old logo stays", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    failing.startBusinessLogo = {
      ok: false,
      status: 400,
      error: { code: "validation_failed", message: "validation_failed" },
    };
    await show();

    await pick(png("bright-home-logo.png", 84 * KB));

    expect(callsOf("startBusinessLogo")).toHaveLength(1);
    expect(storage.puts).toEqual([]);
    expect(callsOf("finishBusinessLogo")).toEqual([]);
    expect(redLine()).toContain("Pick a PNG or JPG under 2 MB.");
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it('Given the PUT or the finish fails, when the owner picks a file, then the row says "The logo did not upload. Try again." and the old logo stays', async () => {
    const old = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    savedLogo = old;
    storage.status = 403;
    await show();

    await pick(png("bright-home-logo.png", 84 * KB));
    const afterPut = {
      text: words(logoRow()),
      src: shownImage()?.getAttribute("src"),
      finishes: callsOf("finishBusinessLogo").length,
    };
    storage.status = 200;
    failing.finishBusinessLogo = {
      ok: false,
      status: 409,
      error: { code: "file_missing", message: "file_missing" },
    };
    await pick(png("bright-home-logo.png", 84 * KB));

    expect(afterPut.text).toContain("The logo did not upload. Try again.");
    expect(afterPut.src).toBe(old.url);
    expect(afterPut.finishes).toBe(0);
    expect(callsOf("finishBusinessLogo")).toHaveLength(1);
    expect(words(logoRow())).toContain("The logo did not upload. Try again.");
    expect(shownImage()?.getAttribute("src")).toBe(old.url);
  });

  it("Given a logo, when the owner clicks Replace and picks a new PNG, then the new logo shows in its place", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    await press(named(logoRow(), "Replace"));

    await pick(png("new-logo.png", 120 * KB));

    const [start] = callsOf("startBusinessLogo");
    expect(start?.body?.id).not.toBe(OLD_LOGO);
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo?.url);
    expect(savedLogo?.id).toBe(start?.body?.id);
    expect(words(logoRow())).toContain("new-logo.png");
    expect(words(logoRow())).toContain("120 KB");
    expect(words(logoRow())).not.toContain("old-logo.png");
  });

  it("Given a logo, when the owner clicks Remove, then the page sends the remove and the initials show", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();

    await press(named(logoRow(), "Remove"));

    expect(callsOf("removeBusinessLogo")).toEqual([{ params: { businessId: A } }]);
    expect(shownImage()).toBeNull();
    expect(named(logoRow(), "Upload")).toBeDefined();
  });

  it("Given a PNG under 2 MB is dropped on the row, then it uploads at once with no Save, and the row and the preview show it", async () => {
    await show();
    const file = png("bright-home-logo.png", 84 * KB);

    const dropped = await drop(file);

    // Else the browser leaves the page to open the file.
    expect(dropped.defaultPrevented).toBe(true);
    expect(storage.puts).toEqual([{ url: UPLOAD_URL, method: "PUT", body: file }]);
    expect(callsOf("finishBusinessLogo")).toHaveLength(1);
    expect(savedLogo).not.toBeNull();
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo?.url);
    expect(previewImage()?.getAttribute("src")).toBe(savedLogo?.url);
    expect(callsOf("updateBusinessDetails")).toEqual([]);
  });

  it('Given a Remove that is refused (404), then the row says "The logo was not removed. Try again."', async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    failing.removeBusinessLogo = {
      ok: false,
      status: 404,
      error: { code: "not_found", message: "not_found" },
    };
    await show();

    await press(named(logoRow(), "Remove"));

    expect(callsOf("removeBusinessLogo")).toHaveLength(1);
    expect(words(logoRow())).toContain("The logo was not removed. Try again.");
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it("Given a logo upload while another row is open, then the typed value of that row stays, Cancel or Save keep the logo and Save's PATCH carries no logo field", async () => {
    await show();
    await press(named(row("Name"), "Edit"));
    await typeName("Bright Home Locks");

    await pick(png("bright-home-logo.png", 84 * KB));
    const added = savedLogo;
    const typedAfterUpload = nameField()?.value;
    await press(named(row("Name"), "Cancel"));
    const afterCancel = shownImage()?.getAttribute("src");
    await press(named(row("Name"), "Edit"));
    await typeName("Bright Home Locks");
    await press(named(row("Name"), "Save"));

    expect(added).not.toBeNull();
    expect(typedAfterUpload).toBe("Bright Home Locks");
    expect(afterCancel).toBe(added?.url);
    expect(callsOf("removeBusinessLogo")).toEqual([]);
    expect(savedLogo).toEqual(added);
    expect(shownImage()?.getAttribute("src")).toBe(added?.url);
    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { name: "Bright Home Locks" } },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in the logo's file name (B595)", () => {
  it("Given a logo file whose name has an odd character, when it is sent, then the file name is clean; with nothing left it is `logo`", async () => {
    await show();

    await pick(png("Key\tPro\u0007.png", 10 * KB));
    await pick(png("\u0007\u0001", 10 * KB));

    const names = Object.values(started).map((one) => one.fileName);
    expect(names).toEqual(["Key Pro .png", "logo"]);
  });
});

// Spec: agent-os/specs/2026-12-26-2140-may-have-worked (B745).
describe("a logo call that may have worked (B745)", () => {
  const CANT_TELL = "We can't tell if this worked. Check your connection and try again.";
  const MAY_HAVE: [string, Result][] = [
    ["a 503", { ok: false, status: 503, error: { code: "storage_unavailable", message: "x" } }],
    ["no answer", { ok: false, error: { code: "service_unavailable", message: "x" } }],
    [
      "a 200 we can't read",
      { ok: false, status: 200, error: { code: "internal_error", message: "x" } },
    ],
  ];
  const READ_FAILS: Result = {
    ok: false,
    status: 503,
    error: { code: "database_busy", message: "database_busy" },
  };
  const withOldLogo = async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    return savedLogo;
  };

  it.each(MAY_HAVE)(
    "Given a last call that may have worked (%s), when the logo is read again and is a new one, then the new logo shows and there is no red line",
    async (_, lost) => {
      await withOldLogo();
      workedThen.finishBusinessLogo = lost;

      await pick(png("new-logo.png", 90 * KB));

      expect(shownImage()?.getAttribute("src")).toBe(savedLogo?.url);
      expect(words(logoRow())).toContain("new-logo.png");
      expect(redLine()).toBe("");
    },
  );

  it.each(
    MAY_HAVE.flatMap(([name, lost]) => [
      [name, "the old one", lost, false] as const,
      [name, "a failed read", lost, true] as const,
    ]),
  )(
    'Given a last call that may have worked (%s), when the logo read again is the old one, or that read fails (%s), then the row says "We can\'t tell if this worked. Check your connection and try again." and the old logo stays',
    async (_, __, lost, readFails) => {
      const old = await withOldLogo();
      failing.finishBusinessLogo = lost;
      if (readFails) failing.getBusinessLogo = READ_FAILS;

      await pick(png("new-logo.png", 90 * KB));

      expect(redLine()).toBe(CANT_TELL);
      expect(shownImage()?.getAttribute("src")).toBe(old.url);
    },
  );

  it.each(["loading", "failed"])(
    "Given a file dropped before the old logo is read (%s), when the last call may have worked and the logo read again is the old one, then the row says the same line",
    async (state) => {
      savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
      let release: () => void = () => undefined;
      if (state === "failed") failing.getBusinessLogo = READ_FAILS;
      else {
        heldRead = new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      failing.finishBusinessLogo = READ_FAILS;
      storage.hold = true;
      await show();
      const before = shownImage();

      await drop(png("new-logo.png", 90 * KB));
      delete failing.getBusinessLogo;
      release();
      storage.release();
      await settle();

      expect(before).toBeNull();
      expect(callsOf("finishBusinessLogo")).toHaveLength(1);
      expect(redLine()).toBe(CANT_TELL);
      expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
    },
  );

  // B390: that read would go out in the next person's name.
  it.each([
    ["the last call", "finishBusinessLogo"],
    ["a Remove", "removeBusinessLogo"],
  ])(
    "Given the session ends during %s, then the logo is not read again and there is no red line",
    async (_, route) => {
      await withOldLogo();
      failing[route] = { ok: false, error: { code: "session_ended", message: "x" } };

      if (route === "removeBusinessLogo") await press(named(logoRow(), "Remove"));
      else await pick(png("new-logo.png", 90 * KB));

      expect(callsOf(route)).toHaveLength(1);
      expect(callsOf("getBusinessLogo")).toHaveLength(1);
      expect(redLine()).toBe("");
    },
  );

  it.each(MAY_HAVE)(
    "Given a Remove that may have worked (%s), when the logo is read again and there is none, then the initials show and there is no red line",
    async (_, lost) => {
      await withOldLogo();
      workedThen.removeBusinessLogo = lost;

      await press(named(logoRow(), "Remove"));

      expect(shownImage()).toBeNull();
      expect(words(logoRow())).toContain("Your initials, until you add a logo");
      expect(redLine()).toBe("");
    },
  );

  it.each([
    ["the logo is still there", false],
    ["that read fails", true],
  ])(
    "Given a Remove that may have worked, when the logo is still there, or that read fails (%s), then the row says the same line and the logo stays",
    async (_, readFails) => {
      const old = await withOldLogo();
      failing.removeBusinessLogo = READ_FAILS;
      if (readFails) failing.getBusinessLogo = READ_FAILS;

      await press(named(logoRow(), "Remove"));

      expect(redLine()).toBe(CANT_TELL);
      expect(shownImage()?.getAttribute("src")).toBe(old.url);
    },
  );

  it.each([
    ["an upload", "finishBusinessLogo", true],
    ["a first upload", "finishBusinessLogo", false],
    ["a Remove", "removeBusinessLogo", true],
  ])(
    "Given such an answer (%s), then Upload, Replace and Remove stay off until the logo is read again",
    async (_, route, hasLogo) => {
      if (hasLogo) savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
      await show();
      failing[route] = READ_FAILS;
      let release: () => void = () => undefined;
      heldRead = new Promise<void>((resolve) => {
        release = resolve;
      });
      const buttons = hasLogo ? ["Replace", "Remove"] : ["Upload"];
      const areOff = () => buttons.map((name) => named(logoRow(), name)?.disabled);

      if (route === "removeBusinessLogo") await press(named(logoRow(), "Remove"));
      else await pick(png("new-logo.png", 90 * KB));
      const whileReading = areOff();
      release();
      await settle();

      expect(whileReading).toEqual(buttons.map(() => true));
      expect(areOff()).toEqual(buttons.map(() => false));
    },
  );

  // A guard: it holds today.
  it.each([
    ["the start", "startBusinessLogo", 503],
    ["the PUT", "PUT", 500],
    ["the last call, refused", "finishBusinessLogo", 409],
  ])(
    'Given the start or the PUT fails, or the last call is refused (409) (%s), then the row says "The logo did not upload. Try again."',
    async (_, route, status) => {
      const old = await withOldLogo();
      if (route === "PUT") storage.status = status;
      else failing[route] = { ok: false, status, error: { code: "x", message: "x" } };

      await pick(png("new-logo.png", 90 * KB));

      expect(redLine()).toBe("The logo did not upload. Try again.");
      expect(shownImage()?.getAttribute("src")).toBe(old.url);
    },
  );
});
