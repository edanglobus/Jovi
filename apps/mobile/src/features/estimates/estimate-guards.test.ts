// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Changed meanwhile" and "Offline and leaving" (B485).
// The real page over a fake API; what is assumed of it is in fake-estimates.ts.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, type Page, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  asks,
  dialog,
  estimate,
  FAILED_AT,
  fakeApi,
  fillItem,
  goBack,
  hasFields,
  isOff,
  late,
  NOW,
  OWNER,
  offline,
  openEstimate,
  pickWay,
  readAgain,
  refused,
  timesLeft,
  tryAgain,
  twoVersions,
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

const draft = async () => {
  api.world.estimates = [estimate()];
  return openEstimate();
};
const CHANGED = "This estimate changed since you opened it";
const decide = async (page: Page) => {
  await page.press("Mark approved");
  await pickWay(page, "By phone");
  await page.press("Confirm");
};
const send = async (page: Page) => {
  await page.press("Send by email");
  await page.press("Confirm");
};

describe("changed meanwhile", () => {
  it.each(["Save draft", "Send by email", "Mark approved", "Mark declined"])(
    "Given another person saved the draft after the page read it, when %s is pressed over typed text, then nothing is written, a notice says it changed, and typed text stays until Show the saved one is pressed",
    async (action) => {
      const page = await draft();
      await type(page, "note", "My words");
      api.savedByAnother();

      await page.press(action);
      const kept = valuesOf(page, "note");
      const words = page.text();
      await page.press("Show the saved one");

      expect(api.writes()).toEqual([]);
      expect(asks(page)).toBe(false);
      expect(words).toContain(CHANGED);
      expect(kept).toEqual(["My words"]);
      expect(valuesOf(page, "note")).toEqual(["Old locks taken away."]);
      expect(page.words()).toContain("Their line");
      expect(page.text()).not.toContain(CHANGED);
    },
  );

  it("Given another person saved the draft while the send check was open, when it is confirmed, then nothing is sent and the page shows theirs and says it changed", async () => {
    const page = await draft();
    await page.press("Send by email");
    api.savedByAnother();

    await page.press("Confirm");

    expect(api.newest().status).toBe("draft");
    expect(asks(page)).toBe(false);
    expect(page.words()).toContain("Their line");
    expect(page.text()).toMatch(/This estimate changed/);
  });

  it("Given an answer's check is open, when something is typed, then the check closes: it was about the saved one", async () => {
    const page = await draft();
    await page.press("Mark approved");
    const before = asks(page);

    await type(page, "note", "My words");

    expect(before).toBe(true);
    expect(asks(page)).toBe(false);
    expect(api.writes()).toEqual([]);
  });

  it("Given 409 `estimate_exists` on the first save, then the typed text stays with the same notice", async () => {
    const page = await openEstimate();
    await fillItem(page, "My line", "1", "10");
    api.world.estimates = [estimate()];

    await page.press("Save draft");
    const words = page.text();
    const kept = valuesOf(page, "text");
    await page.press("Show the saved one");

    expect(words).toContain(CHANGED);
    expect(kept).toEqual(["My line"]);
    expect(page.words()).toContain("Smart lock");
  });

  const as = (status: "sent" | "approved" | "declined" | "expired") => () => {
    api.world.estimates = [{ ...api.newest(), status }];
  };
  const replaced = () => {
    api.world.estimates = [estimate({ status: "sent", version: 2 })];
  };
  const closed = () => {
    api.world.jobStatus = "done";
  };
  const otherTotal = () => {
    api.world.estimates = [{ ...api.newest(), totalCents: 50_000 }];
  };
  it.each([
    [
      "estimate_frozen",
      send,
      as("sent"),
      "Sent",
      "This estimate was sent or decided meanwhile, so it can't be changed",
    ],
    [
      "estimate_approved",
      send,
      as("approved"),
      "Approved",
      "The customer already approved a version of this estimate",
    ],
    ["estimate_replaced", decide, replaced, "Version 2", "A newer version took this one's place"],
    [
      "already_decided",
      decide,
      as("declined"),
      "Declined",
      "Someone already marked the customer's answer",
    ],
    [
      "estimate_expired",
      decide,
      as("expired"),
      "Expired",
      "This estimate expired. Make a new version to send it again.",
    ],
    ["job_closed", send, closed, "Draft", "This job is closed, so its estimate can't change"],
    [
      "total_changed",
      decide,
      otherTotal,
      "$500.00",
      "The total changed. Check the new total, then mark it again.",
    ],
  ] as const)(
    "Given 409 `%s`, when an action answers it, then the page reads again, shows it as it is now and says in one line why nothing happened",
    async (code, act, meanwhile, now, why) => {
      const page = await draft();
      const route = act === send ? "sendEstimate" : "decideEstimateByHand";
      api.routes[route] = () => {
        meanwhile();
        return refused(409, code);
      };

      await act(page);

      expect(page.words()).toContain(now);
      expect(page.text()).toContain(why);
      expect(asks(page)).toBe(false);
      expect(api.sentTo(route)).toHaveLength(1);
      expect(page.text()).not.toContain(CHANGED);
    },
  );

  it("Given typed text, when the estimate is read again in the background, then the typed text stays", async () => {
    const page = await draft();
    await type(page, "note", "My words");
    api.savedByAnother();
    const before = api.reads();

    await readAgain();

    expect(api.reads()).toBeGreaterThan(before);
    expect(valuesOf(page, "note")).toEqual(["My words"]);
    expect(page.words()).toContain("Rekey cylinder");
  });

  it.each([
    ["is another one", () => ({ ok: true, value: { taxBasisPoints: 700 } })],
    ["fails", offline],
  ])(
    "Given typed text, when the rate is read again in the background and %s, then the typed text stays",
    async (_, answer) => {
      const page = await openEstimate();
      await type(page, "text", "My line");
      api.routes.getBusinessTaxRate = answer;

      await readAgain();

      expect(api.sentTo("getBusinessTaxRate").length).toBeGreaterThan(1);
      expect(valuesOf(page, "text")).toEqual(["My line"]);
      expect(valuesOf(page, "tax")).toEqual(["8.25%"]);
    },
  );
});

describe("offline", () => {
  it("Given no network, when the page opens, then it shows the app's offline state with Try again", async () => {
    api.world.estimates = [estimate()];
    const online = seen.api;
    seen.api = offline;
    const page = await openEstimate();
    const words = page.words();
    const fields = hasFields(page);
    seen.api = online;

    await page.press("Try again");

    expect(words).toContain("You're offline");
    expect(fields).toBe(false);
    expect(page.text()).toContain("E-1007");
  });

  it("Given no network, when the page opens and Try again is pressed online, then the business's time zone is read again too, and the days are in it", async () => {
    // 9 PM on Dec 22 in Chicago, already Dec 23 in UTC.
    api.world.estimates = [estimate({ status: "sent" })];
    const online = seen.api;
    seen.api = offline;
    const page = await openEstimate();
    seen.api = online;

    await page.press("Try again");

    expect(api.sentTo("getBusinessTimeZone")).toHaveLength(1);
    expect(page.text()).toContain("Dec 22, 2026");
  });

  const cases: [string, string, () => void, (page: Page) => Promise<void>][] = [
    [
      "save",
      "createEstimate",
      () => undefined,
      async (page) => {
        await fillItem(page, "My line", "1", "10");
        await page.press("Save draft");
      },
    ],
    ["send", "sendEstimate", () => api.world.estimates.push(estimate()), send],
    [
      "resend",
      "resendEstimate",
      () => api.world.estimates.push(estimate({ status: "sent", emailFailedAt: FAILED_AT })),
      (page) => page.press("Resend"),
    ],
    ["answer", "decideEstimateByHand", () => api.world.estimates.push(estimate()), decide],
    [
      "new version",
      "reviseEstimate",
      () => api.world.estimates.push(estimate({ status: "sent" })),
      (page) => page.press("Make a new version"),
    ],
  ];
  it.each(cases)(
    "Given no network, when a %s is pressed, then a line says no change was confirmed, and Try again sends the same Idempotency-Key",
    async (_, route, given, act) => {
      given();
      const page = await openEstimate();
      api.routes[route] = offline;
      await act(page);
      const words = page.text();
      api.routes[route] = api.real[route] as () => unknown;

      await tryAgain(page);

      const [first, again, ...more] = api.keysOf(route);
      expect(words).toContain("No internet. Try again when you're back online");
      expect(first).toBeTruthy();
      expect(again).toBe(first);
      expect(more).toEqual([]);
      expect(page.text()).not.toContain("No internet");
    },
  );

  it.each(["Save draft", "Send by email", "Mark approved", "Mark declined", "Resend"])(
    "Given no network and typed text, when %s is pressed, then a line says no change was confirmed and the typed text stays",
    async (action) => {
      api.world.estimates = twoVersions({ status: "sent", emailFailedAt: FAILED_AT });
      const page = await openEstimate();
      await type(page, "note", "My words");
      seen.api = offline;

      await page.press(action);

      expect(page.text()).toContain("No internet. Try again when you're back online");
      expect(asks(page)).toBe(false);
      expect(valuesOf(page, "note")).toEqual(["My words"]);
    },
  );

  it("Given no network, when a save is pressed, then the typed text stays, and another text gets a new Idempotency-Key", async () => {
    const page = await openEstimate();
    await fillItem(page, "My line", "1", "10");
    api.routes.createEstimate = offline;
    await page.press("Save draft");
    const kept = valuesOf(page, "text");

    await type(page, "price", "12");
    await page.press("Save draft");

    const [first, second] = api.keysOf("createEstimate");
    expect(kept).toEqual(["My line"]);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("Given an edit that landed but whose answer got lost, when Try again is pressed, then it counts as saved: no second edit and no notice about someone else", async () => {
    const page = await draft();
    await type(page, "tax", "0");
    api.routes.editEstimate = (input) => {
      api.real.editEstimate?.(input);
      return offline();
    };
    await page.press("Save draft");

    await page.press("Try again");

    expect(api.sentTo("editEstimate")).toHaveLength(1);
    expect(page.words()).toContain("$434.00");
    expect(page.text()).not.toContain(CHANGED);
    expect(isOff(page, "Save draft")).toBe(true);
  });

  it("Given a send that landed but whose answer got lost, when it is tried again, then the page shows Sent and sends no second one", async () => {
    const page = await draft();
    api.routes.sendEstimate = (input) => {
      api.real.sendEstimate?.(input);
      return offline();
    };
    await send(page);

    await tryAgain(page);

    expect(api.sentTo("sendEstimate")).toHaveLength(1);
    expect(page.words()).toContain("Sent");
    expect(page.text()).not.toMatch(/changed/);
    expect(asks(page)).toBe(false);
  });
});

describe("leaving", () => {
  it("Given unsaved changes, when the person goes back, then a check asks Keep editing or Leave without saving; Keep editing keeps the text", async () => {
    const page = await draft();
    await type(page, "note", "My words");

    await goBack();
    const check = dialog(page);
    const held = timesLeft();
    await page.press("Keep editing");
    const kept = valuesOf(page, "note");
    await page.press("Back");
    await page.press("Leave without saving");

    expect(check).toContain("Leave without saving?");
    expect(held).toBe(0);
    expect(kept).toEqual(["My words"]);
    expect(timesLeft()).toBe(1);
    expect(api.writes()).toEqual([]);
  });

  it("Given nothing unsaved, when the person goes back, then nothing is asked", async () => {
    const page = await draft();
    await type(page, "note", "My words");
    await page.press("Save draft");

    await page.press("Back");

    expect(dialog(page)).toBe("");
    expect(timesLeft()).toBe(1);
  });

  it("Given unsaved changes, when the person signs out or the session ends, then no check holds it up and the text is gone", async () => {
    const page = await draft();
    await type(page, "note", "My words");
    const heldBefore = seen.guard.on;

    seen.signedIn = false;
    await settle();

    expect(heldBefore).toBe(true);
    expect(seen.guard.on).toBe(false);
    expect(dialog(page)).toBe("");
    expect(JSON.stringify(page.all())).not.toContain("My words");
  });

  it("Given the page was left, when a late answer comes, then nothing shows and nothing is held", async () => {
    const answer = late();
    const page = await draft();
    await type(page, "note", "My words");
    api.routes.editEstimate = answer.answer;
    await page.press("Save draft");

    await leave();
    // Every change is seen: an answer nobody watches leaves memory a moment later.
    const held: unknown[] = [];
    const cache = (seen.client as QueryClient).getQueryCache();
    const stop = cache.subscribe(({ query }) => held.push(query.state.data));
    answer.release(api.real.editEstimate?.(api.sentTo("editEstimate")[0] ?? {}));
    await settle();
    stop();

    expect(api.newest().note).toBe("My words");
    expect(JSON.stringify(held)).not.toContain("My words");
    expect(JSON.stringify(cache.getAll().map((one) => one.state.data))).not.toContain("My words");
  });

  it("Given a version 2 draft with unsaved text, when Resend ran, then going back still asks", async () => {
    api.world.estimates = twoVersions({ status: "sent", emailFailedAt: FAILED_AT });
    const page = await openEstimate();
    await type(page, "note", "My words");
    await page.press("Resend");

    await goBack();

    expect(dialog(page)).toContain("Leave without saving?");
    expect(timesLeft()).toBe(0);
  });
});
