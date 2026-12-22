// B148 acceptance (Web: Logo card in Business details). Spec:
// agent-os/specs/2026-12-21-0730-business-logo. Design:
// design/web/new-business-logo-settle-up-day-and-close-photo-web (269:13036, 269:13232, 269:13447).
// The Settings page with its hooks in happy-dom. No network: getApi is a fake that answers by
// route id, and the PUT of the file to the signed Storage link goes through a fake fetch.
// Assumed markup: as BusinessDetailsDrawer.dom.test.tsx, plus a card (`<section>`) whose `<h3>`
// reads "Logo". It holds one `<input type="file">` (it may be hidden; the drop zone and Replace
// open it). With a logo it shows an `<img>` with the read link, the file name, the size and the
// buttons Replace and Remove. The drop zone's red state carries `data-state="error"` or
// `aria-invalid="true"` on the drop zone (or the card) and shows the message.
import type { BusinessDetails, BusinessLogo } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

function answer(route: string, input: unknown): Result {
  const failure = failing[route];
  if (failure) return failure;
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
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SettingsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const named = (scope: ParentNode | null | undefined, name: string) =>
  [...(scope?.querySelectorAll("button, a") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  ) as HTMLButtonElement | undefined;
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);
const routesCalled = () => api.calls.map((call) => call.route);

/** The card titles in the drawer, top to bottom. */
const cardTitles = () => [...(dialog()?.querySelectorAll("section h3") ?? [])].map(words);

/** The Logo card. */
function logoCard(): HTMLElement {
  const title = [...(dialog()?.querySelectorAll("section h3") ?? [])].find(
    (one) => words(one) === "Logo",
  );
  const section = title?.closest("section");
  if (!(section instanceof HTMLElement)) throw new Error("no Logo card");
  return section;
}

/** True when the drop zone (or the card) shows the red state. */
const isRed = () =>
  Boolean(logoCard().querySelector('[data-state="error"], [aria-invalid="true"]')) ||
  logoCard().getAttribute("data-state") === "error";

const shownImage = () => logoCard().querySelector("img");

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function openDrawer() {
  await press(named(document, "Business details"));
}

/** Picks a file in the Logo card's file input, as the browser does after a click or a drop. */
async function pick(file: File) {
  const input = logoCard().querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input in the Logo card");
  act(() => {
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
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

describe("Logo card in Business details (B148)", () => {
  it('Given the owner opens Business details, when it loads, then the cards are Business, Logo, Settle-up day, Google, in that order, and the Logo card says "Logo" and "Shown on receipts and customer emails"', async () => {
    await show();

    await openDrawer();

    expect(cardTitles()).toEqual(["Business", "Logo", "Settle-up day", "Google review link"]);
    expect(words(logoCard())).toContain("Shown on receipts and customer emails");
  });

  it('Given the business has no logo, when the Logo card shows, then it has the drop zone with "Upload your logo" and "PNG or JPG, up to 2 MB. Square works best."', async () => {
    await show();

    await openDrawer();

    expect(words(logoCard())).toContain("Upload your logo");
    expect(words(logoCard())).toContain("PNG or JPG, up to 2 MB. Square works best.");
    expect(shownImage()).toBeNull();
    expect(named(logoCard(), "Remove")).toBeUndefined();
    expect(callsOf("getBusinessLogo")).toEqual([{ params: { businessId: A } }]);
  });

  it('Given the business has a logo, when the Logo card shows, then it has the image, the file name, the size ("84 KB"), Replace and Remove', async () => {
    savedLogo = logoOf(OLD_LOGO, "bright-home-logo.png", 84 * KB);
    await show();

    await openDrawer();

    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
    expect(words(logoCard())).toContain("bright-home-logo.png");
    expect(words(logoCard())).toContain("84 KB");
    expect(named(logoCard(), "Replace")).toBeDefined();
    expect(named(logoCard(), "Remove")).toBeDefined();
    expect(words(logoCard())).not.toContain("Upload your logo");
  });

  it("Given no logo, when the owner picks an 84 KB PNG, then the page starts the logo, PUTs the file to the upload link, finishes it, and the card shows the new logo with Replace and Remove", async () => {
    await show();
    await openDrawer();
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
    expect(words(logoCard())).toContain("bright-home-logo.png");
    expect(words(logoCard())).toContain("84 KB");
    expect(named(logoCard(), "Replace")).toBeDefined();
    expect(named(logoCard(), "Remove")).toBeDefined();
  });

  it('Given an upload is running, when the card shows, then it says "Uploading..." and Replace and Remove are off', async () => {
    savedLogo = logoOf(OLD_LOGO, "bright-home-logo.png", 84 * KB);
    storage.hold = true;
    await show();
    await openDrawer();

    await pick(png("new-logo.png", 90 * KB));

    expect(words(logoCard())).toContain("Uploading...");
    expect(named(logoCard(), "Replace")?.disabled).toBe(true);
    expect(named(logoCard(), "Remove")?.disabled).toBe(true);
    storage.release();
    await settle();
    expect(words(logoCard())).not.toContain("Uploading...");
  });

  // B390: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (Answers still on their way)
  it("Given a logo file on its way to Storage, when the session ends before it is stored, then the finish is not sent in the next person's name", async () => {
    storage.hold = true;
    await show();
    await openDrawer();
    await pick(png("new-logo.png", 90 * KB));

    auth.run += 1;
    storage.release();
    await settle();

    expect(storage.puts).toHaveLength(1);
    expect(callsOf("finishBusinessLogo")).toEqual([]);
  });

  it('Given a logo, when the owner picks a 6.4 MB PNG named bright-home-logo.png, then no request is sent, the drop zone turns red with "bright-home-logo.png is 6.4 MB. Pick a PNG or JPG under 2 MB." and the old logo stays', async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    await openDrawer();
    const callsBefore = api.calls.length;

    await pick(png("bright-home-logo.png", Math.round(6.4 * MB)));

    expect(api.calls.slice(callsBefore)).toEqual([]);
    expect(storage.puts).toEqual([]);
    expect(isRed()).toBe(true);
    expect(words(logoCard())).toContain(
      "bright-home-logo.png is 6.4 MB. Pick a PNG or JPG under 2 MB.",
    );
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it('Given a logo, when the owner picks logo.gif, then no request is sent, the drop zone turns red with "logo.gif is not a PNG or JPG. Pick a PNG or JPG under 2 MB." and the old logo stays', async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    await openDrawer();
    const callsBefore = api.calls.length;

    await pick(new File([new Uint8Array(20 * KB)], "logo.gif", { type: "image/gif" }));

    expect(api.calls.slice(callsBefore)).toEqual([]);
    expect(storage.puts).toEqual([]);
    expect(isRed()).toBe(true);
    expect(words(logoCard())).toContain(
      "logo.gif is not a PNG or JPG. Pick a PNG or JPG under 2 MB.",
    );
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it("Given the API answers 400 to the start, when the owner picks a file, then the card shows the same red state and the old logo stays", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    failing.startBusinessLogo = {
      ok: false,
      status: 400,
      error: { code: "validation_failed", message: "validation_failed" },
    };
    await show();
    await openDrawer();

    await pick(png("bright-home-logo.png", 84 * KB));

    expect(callsOf("startBusinessLogo")).toHaveLength(1);
    expect(storage.puts).toEqual([]);
    expect(callsOf("finishBusinessLogo")).toEqual([]);
    expect(isRed()).toBe(true);
    expect(words(logoCard())).toContain("Pick a PNG or JPG under 2 MB.");
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo.url);
  });

  it('Given the PUT or the finish fails, when the owner picks a file, then the card says "The logo did not upload. Try again." and the old logo stays', async () => {
    const old = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    savedLogo = old;
    storage.status = 403;
    await show();
    await openDrawer();

    await pick(png("bright-home-logo.png", 84 * KB));
    const afterPut = {
      text: words(logoCard()),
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
    expect(words(logoCard())).toContain("The logo did not upload. Try again.");
    expect(shownImage()?.getAttribute("src")).toBe(old.url);
  });

  it("Given a logo, when the owner clicks Replace and picks a new PNG, then the new logo shows in its place", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    await openDrawer();
    await press(named(logoCard(), "Replace"));

    await pick(png("new-logo.png", 120 * KB));

    const [start] = callsOf("startBusinessLogo");
    expect(start?.body?.id).not.toBe(OLD_LOGO);
    expect(shownImage()?.getAttribute("src")).toBe(savedLogo?.url);
    expect(savedLogo?.id).toBe(start?.body?.id);
    expect(words(logoCard())).toContain("new-logo.png");
    expect(words(logoCard())).toContain("120 KB");
    expect(words(logoCard())).not.toContain("old-logo.png");
  });

  it("Given a logo, when the owner clicks Remove, then the page sends the remove and the drop zone shows again", async () => {
    savedLogo = logoOf(OLD_LOGO, "old-logo.png", 84 * KB);
    await show();
    await openDrawer();

    await press(named(logoCard(), "Remove"));

    expect(callsOf("removeBusinessLogo")).toEqual([{ params: { businessId: A } }]);
    expect(shownImage()).toBeNull();
    expect(words(logoCard())).toContain("Upload your logo");
  });

  it("Given the owner added a logo, when they click Cancel or Save, then the logo stays and Save's PATCH carries no logo field", async () => {
    await show();
    await openDrawer();
    await pick(png("bright-home-logo.png", 84 * KB));
    const added = savedLogo;

    await press(named(dialog(), "Cancel"));
    await openDrawer();
    const afterCancel = shownImage()?.getAttribute("src");
    const name = dialog()?.querySelector<HTMLInputElement>("label input");
    if (name) {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      act(() => {
        setValue?.call(name, "Bright Home Locks");
        name.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    await press(named(dialog(), "Save"));

    expect(added).not.toBeNull();
    expect(afterCancel).toBe(added?.url);
    expect(callsOf("removeBusinessLogo")).toEqual([]);
    expect(savedLogo).toEqual(added);
    for (const patch of callsOf("updateBusinessDetails")) {
      expect(Object.keys(patch.body ?? {}).filter((key) => /logo/i.test(key))).toEqual([]);
    }
  });
});
