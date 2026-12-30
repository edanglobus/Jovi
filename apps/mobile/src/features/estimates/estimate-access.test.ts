// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Permissions" and "Small screens and access" (B485). The
// real page over a fake API; what is assumed of it is in fake-estimates.ts.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  B,
  EMAIL,
  estimate,
  FAILED_AT,
  fakeApi,
  fieldNames,
  fillItem,
  hasFields,
  isOff,
  NOW,
  OTHER_PERSON,
  OWNER,
  openEstimate,
  readAgain,
  readOut,
  refused,
  TECH,
  type,
  valuesOf,
} from "./fake-estimates";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("./fake-estimates")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

let api: Api;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// The app has no @types/node, so type just the fs calls we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
};
/** A file's text; one that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  return fs.existsSync(url) ? fs.readFileSync(url, "utf8") : "";
};

const draft = async () => {
  api.world.estimates = [estimate()];
  return openEstimate();
};
/** Everything of the estimate, the job and what was typed that a refused person must not see. */
const PRIVATE = /1007|Sarah Miller|example\.com|Rekey cylinder|Old locks|My words|469\.81/;

describe("who may do what", () => {
  it("Given a tech on their own job, when the page shows, then they can build, save, send and make a new version, and there is no Mark approved, no Mark declined and no customer email", async () => {
    seen.businesses = { [A]: TECH };
    const page = await openEstimate();
    const seenWords = [page.text()];
    await fillItem(page, "Rekey cylinder", "2", "45");
    await page.press("Save draft");
    seenWords.push(page.text());
    await page.press("Send by email");
    seenWords.push(page.text());
    await page.press("Confirm");
    seenWords.push(page.text());
    await page.press("Make a new version");

    expect(api.writes().map(({ id }) => id)).toEqual([
      "createEstimate",
      "sendEstimate",
      "reviseEstimate",
    ]);
    expect(seenWords.join(" ")).toContain("Sarah Miller");
    expect(seenWords.join(" ")).not.toMatch(/Mark (approved|declined)/);
    expect(seenWords.join(" ")).not.toContain(EMAIL);
    // The owner's reads: a tech would only be refused.
    expect([...api.sentTo("getJobDetail"), ...api.sentTo("getCustomer")]).toEqual([]);
  });

  it("Given an owner, when a draft shows, then the customer, their email, the job type and the address are on the page", async () => {
    const page = await draft();

    for (const words of ["Sarah Miller", EMAIL, "Lock change", "12 Oak St"]) {
      expect(page.text()).toContain(words);
    }
  });

  it("Given a tech whose customer has no email, when the send answers 422 `no_customer_email`, then the page says to ask the owner to add one and the draft stays", async () => {
    seen.businesses = { [A]: TECH };
    api.world.email = null;
    const page = await draft();
    await page.press("Send by email");

    await page.press("Confirm");

    expect(page.text()).toContain("This customer has no email. Ask the owner to add one.");
    expect(page.words()).toContain("Draft");
    expect(isOff(page, "Confirm")).toBeUndefined();
    expect(page.words()).toContain("Rekey cylinder");
  });

  it("Given an owner whose customer has no email, when a draft shows, then Send by email is off with the reason, and Mark approved and Mark declined work", async () => {
    api.world.email = null;

    const page = await draft();

    expect(isOff(page, "Send by email")).toBe(true);
    expect(page.text()).toContain("This customer has no email. Add one to send the estimate.");
    expect([isOff(page, "Mark approved"), isOff(page, "Mark declined")]).toEqual([false, false]);
  });

  it.each([
    ["without `job.close` in the business", { [A]: ["job.view_all", "customer.view"] }],
    ["with `job.close` only in another business", { [A]: ["job.accept"], [B]: OWNER }],
  ])(
    "Given a person %s, when they open the page's link, then nothing about an estimate is asked for and the page says no access",
    async (_, businesses) => {
      api.world.estimates = [estimate()];
      seen.businesses = businesses;

      const page = await openEstimate();

      expect(page.words()).toContain("No access to this page");
      expect(hasFields(page)).toBe(false);
      expect(api.calls.filter(({ id }) => /Estimate|TaxRate/.test(id))).toEqual([]);
    },
  );

  it.each([
    ["an owner", OWNER, "getJobDetail"],
    ["a tech", TECH, "getJobWork"],
  ])(
    "Given a job of another tech or business, when %s opens the page by a link, then it says the job isn't available and shows no form",
    async (_, actions, route) => {
      seen.businesses = { [A]: actions };
      api.routes[route] = () => refused(404, "not_found");

      const page = await openEstimate();

      expect(page.words()).toContain("This job isn't available");
      expect(hasFields(page)).toBe(false);
      expect(isOff(page, "Save draft")).toBeUndefined();
      expect(api.writes()).toEqual([]);
    },
  );

  it.each([
    ["getJobEstimate", 403, "permission_denied"],
    ["getJobEstimate", 403, "no_business"],
    ["getJobDetail", 404, "not_found"],
  ])(
    "Given `%s` answers %s `%s` after the page showed an estimate, then the names, items and note no longer show",
    async (route, status, code) => {
      const page = await draft();
      const before = page.text();
      api.routes[route] = () => refused(status, code);

      await readAgain();

      expect(before).toMatch(PRIVATE);
      expect(page.text()).not.toMatch(PRIVATE);
      expect(hasFields(page)).toBe(false);
    },
  );

  it.each([
    [403, "permission_denied"],
    [404, "not_found"],
  ])(
    "Given a save answers %s `%s`, then the names, items, note and typed text no longer show",
    async (status, code) => {
      const page = await draft();
      await type(page, "note", "My words");
      api.routes.editEstimate = () => refused(status, code);
      api.routes.getJobEstimate = (input) =>
        api.sentTo("editEstimate").length > 0
          ? refused(status, code)
          : api.real.getJobEstimate?.(input);
      api.routes.getJobDetail = () => refused(status, code);

      await page.press("Save draft");

      expect(api.sentTo("editEstimate")).toHaveLength(1);
      expect(page.text()).not.toMatch(PRIVATE);
      expect(hasFields(page)).toBe(false);
    },
  );

  it("Given another person signs in on the phone, then nothing typed or read by the first one shows", async () => {
    const page = await draft();
    await type(page, "note", "My words");
    for (const id of ["getJobEstimate", "getJobDetail", "getCustomer"]) {
      api.routes[id] = () => refused(404, "not_found");
    }

    seen.userId = OTHER_PERSON;
    await settle();

    expect(page.text()).not.toMatch(PRIVATE);
    expect(valuesOf(page, "note").join("")).not.toContain("My words");
    expect(api.writes()).toEqual([]);
  });

  it("Given an estimate was typed and saved, then nothing of it is kept on the phone, in a route or in a log", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    const page = await draft();
    await type(page, "note", "My words");
    await page.press("Save draft");
    await leave();

    const { push, navigate, replace } = seen.router;
    const out = [push, navigate, replace, ...Object.values(seen.storage), ...logs].map(
      (spy) => spy.mock.calls,
    );
    const cache = (seen.client as QueryClient).getQueryCache().getAll();
    expect(api.sentTo("editEstimate")).toHaveLength(1);
    expect(JSON.stringify(out)).not.toMatch(PRIVATE);
    expect(JSON.stringify(cache.map((one) => one.state.data))).not.toMatch(/1007|My words/);
  });
});

describe("small screens and access", () => {
  it("Given a screen reader, then each item's fields and Remove name their item", async () => {
    const page = await draft();
    await page.press("Smart lock");
    const named = fieldNames(page);
    const remove = isOff(page, "Remove Smart lock");

    await page.press("Add item");

    expect(named).toEqual(
      expect.arrayContaining(["Item 2", "Quantity of Smart lock", "Price of Smart lock"]),
    );
    expect(remove).toBe(false);
    expect(fieldNames(page)).toEqual(
      expect.arrayContaining(["Item 4", "Quantity of Item 4", "Price of Item 4"]),
    );
    expect(isOff(page, "Remove Item 4")).toBe(false);
  });

  it("Given a screen reader, when a notice comes, then it is read out", async () => {
    const page = await draft();
    await type(page, "note", "My words");
    api.savedByAnother();
    await page.press("Save draft");
    const conflict = readOut(page);
    await leave();

    api.world.estimates = [estimate({ status: "sent", emailFailedAt: FAILED_AT })];
    const marked = await openEstimate();
    const failed = readOut(marked);
    await marked.press("Resend");

    expect(conflict).toContain("This estimate changed since you opened it");
    expect(failed).toContain("The email didn't go out");
    expect(readOut(marked)).toContain("Emailing it again");
  });
});

describe("the page's route", () => {
  it("Given the route `estimate/[jobId]`, then it opens the page through the feature's door, drawn anew for another job, and the root layout names it", () => {
    const route = read("../../app/estimate/[jobId].tsx");
    const layout = read("../../app/_layout.tsx");

    expect(route).toMatch(/<EstimateScreen\b/);
    expect(route).toMatch(/from "\.\.\/\.\.\/features\/estimates"/);
    expect(route).toMatch(/key=\{`\$\{businessId\}\.\$\{jobId\}`\}/);
    expect(layout).toMatch(/<Stack\.Screen name="estimate\/\[jobId\]"/);
  });

  it("Given the feature's door, then the screen is loaded on first use, so a feature tested in node can import it", () => {
    const door = read("index.ts");

    expect(door).toMatch(/\bestimateRoute\b/);
    expect(door).toMatch(/require\("\.\/screens\/EstimateScreen"\)/);
    expect(door).not.toMatch(/from "\.\.\/(tech-job|owner-job)"/);
  });
});
