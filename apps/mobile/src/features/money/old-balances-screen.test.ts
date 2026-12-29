// Spec: agent-os/specs/2026-12-26-0830-settle-up-fresh-list (B711): Money and a tech's balance over old
// balances. The real routes, screens and hooks run on a fake API. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import MoneyRoute from "../../app/(tabs)/money";
import TechBalanceRoute from "../../app/balances/[businessId]/[techId]";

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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../invoices", async () => (await import("../../../test/screen.fake")).invoices());
// Money's other parts are their own features and have their own tests.
vi.mock("../insights", () => ({ EarnedThisWeek: () => null }));
vi.mock("./components/LookBack", () => ({ LookBack: () => null }));
vi.mock("../business-settings", () => ({ useSettleUpWeekday: () => undefined }));

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];

const balanceOf = (techId: string, techName: string, balanceCents: number) => ({
  techId,
  techName,
  balanceCents,
  jobs: 6,
  settledAt: null,
});
const daniOwes = (cents = -31_000) => good({ balances: [balanceOf(DANI, "Dani", cents)] });

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    listBalances: () => daniOwes(),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobsToSettle: () => bad("internal_error", 500),
    listLedgerEntries: () => good({ items: [], nextCursor: null }),
    closeSettlement: () => good({ settlement: {} }),
  });
});
afterEach(async () => {
  await leave();
  // The settle desk lives until its person leaves, with the query client it was made with.
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

const SCREENS = [
  {
    screen: "Money",
    openIt: () => open(MoneyRoute),
    button: "Settle up with Dani",
  },
  {
    screen: "a tech's balance",
    openIt: () => open(TechBalanceRoute, { businessId: A, techId: DANI }),
    button: "Settle up",
  },
];
const FAILS = {
  offline: () => bad("service_unavailable"),
  failed: () => bad("internal_error", 500),
  noCode: () => {
    throw new Error("a bug, not an answer");
  },
};
const WAYS = [
  { way: "the phone goes offline", offline: true, answer: FAILS.offline, says: "No connection" },
  {
    way: "the balances can't be read again",
    offline: false,
    answer: FAILS.failed,
    says: "Couldn't refresh",
  },
  {
    way: "a read fails without a code",
    offline: false,
    answer: FAILS.noCode,
    says: "Couldn't refresh",
  },
];
const EACH = SCREENS.flatMap((one) => WAYS.map((way) => ({ ...one, ...way })));

const saved = (says: string) => new RegExp(`${says}\\. Saved 2:10\\sPM`);
const ANY_SAVED = /Saved \d/;

/** A read while the screen stays, also under an open check. */
async function readAgain() {
  void (seen.client as QueryClient).invalidateQueries();
  await settle();
}
async function getOld({ offline, answer }: { offline: boolean; answer: () => unknown }) {
  await settle(5 * 60_000);
  seen.offline = offline;
  api.routes.listBalances = answer;
  await readAgain();
}
async function getFresh(cents?: number) {
  seen.offline = false;
  api.routes.listBalances = () => daniOwes(cents);
  await readAgain();
}
/** The button a person presses, by its words or its spoken name. */
const button = (page: Page, name: string) =>
  page
    .all()
    .find(
      ({ type, props, kids }) =>
        ["Action", "Button", "LegacyButton"].includes(type) &&
        (props["aria-label"] === name || kids.includes(name)),
    )?.props;
const isOn = (page: Page, name: string) => {
  const found = button(page, name);
  return found !== undefined && !found.disabled;
};
async function press(page: Page, name: string) {
  const found = button(page, name);
  if (!found) throw new Error(`no button "${name}": ${page.text()}`);
  if (!found.disabled) (found.onPress as () => void)();
  await settle();
}
/** The check's own main button: the page has a Try again too. */
const main = (page: Page) =>
  page
    .all()
    .filter(({ type }) => type === "Button")
    .map(({ props, kids }) => ({ label: String(kids[0]), disabled: props.disabled as boolean }))
    .at(-1) as { label: string; disabled: boolean };

describe("old balances", () => {
  it.each(EACH)(
    "Given $screen, when $way, then the balances stay with their time, and Try again reads them",
    async ({ openIt, offline, answer, says }) => {
      const page = await openIt();

      await getOld({ offline, answer });
      const old = page.text();
      seen.offline = false;
      api.routes.listBalances = () => daniOwes(-500);
      await press(page, "Try again");

      expect(old).toContain("$310.00");
      expect(old).toMatch(saved(says));
      expect(page.text()).toContain("$5.00");
      expect(page.text()).not.toMatch(ANY_SAVED);
    },
  );

  it.each(EACH)(
    "Given $screen, when $way and the button is pressed, then no check opens and nothing is sent",
    async ({ openIt, button: name, ...way }) => {
      const page = await openIt();
      const wasOn = isOn(page, name);

      await getOld(way);
      await press(page, name);

      expect(wasOn).toBe(true);
      expect(page.has("SheetPage")).toBe(false);
      expect(api.asked("closeSettlement")).toEqual([]);
    },
  );

  it.each(SCREENS)(
    "Given $screen and nothing read yet, when the phone is offline, then it shows its offline state, with no saved line",
    async ({ openIt }) => {
      seen.offline = true;
      api.routes.listBalances = FAILS.offline;

      const page = await openIt();

      expect(page.text()).toContain("No connection");
      expect(page.text()).not.toMatch(ANY_SAVED);
      expect(isOn(page, "Try again")).toBe(true);
    },
  );
});

describe("a check that is open when the balances get old", () => {
  it.each(EACH)(
    "Given $screen, when $way, then the check can't send, and Cancel closes it",
    async ({ openIt, button: name, ...way }) => {
      const page = await openIt();
      await press(page, name);

      await getOld(way);
      const asked = page.text();
      await press(page, "Dani paid me $310.00");
      const sent = api.asked("closeSettlement");
      await press(page, "Cancel");

      expect(asked).toContain("Dani gives you | $310.00");
      expect(sent).toEqual([]);
      expect(page.has("SheetPage")).toBe(false);
    },
  );

  it.each(SCREENS)(
    "Given $screen and a send that failed, when the balances are old, then Try again in the check is off",
    async ({ openIt, button: name }) => {
      const page = await openIt();
      await press(page, name);
      api.routes.closeSettlement = FAILS.failed;
      api.routes.listBalances = FAILS.failed;

      await press(page, "Dani paid me $310.00");

      expect(api.asked("closeSettlement")).toHaveLength(1);
      expect(main(page)).toMatchObject({ label: "Try again", disabled: true });
    },
  );

  it.each(EACH)(
    "Given $screen, when $way and they are read again, then the check sends once, with the amount it shows",
    async ({ openIt, button: name, ...way }) => {
      const page = await openIt();
      await press(page, name);
      await getOld(way);
      const wasOff = main(page).disabled;

      await getFresh(-500);
      const line = page.text();
      await press(page, "Dani paid me $310.00");

      expect(wasOff).toBe(true);
      expect(line).not.toMatch(ANY_SAVED);
      expect(line).toContain("Dani gives you | $310.00");
      expect(api.asked("closeSettlement")).toEqual([
        {
          body: { businessId: A, techId: DANI, seenBalanceCents: -31_000 },
          idempotencyKey: expect.any(String),
        },
      ]);
    },
  );
});

describe("fresh balances", () => {
  it.each(SCREENS)(
    "Given $screen, when the owner confirms, then the settle-up is sent, and no saved line shows",
    async ({ openIt, button: name }) => {
      const page = await openIt();
      const line = page.text();

      await press(page, name);
      await press(page, "Dani paid me $310.00");

      expect(line).not.toMatch(ANY_SAVED);
      expect(api.asked("closeSettlement")).toHaveLength(1);
      expect(page.has("SheetPage")).toBe(false);
    },
  );

  // Spec: agent-os/specs/2026-12-27-1346-settle-like-people (B865)
  it.each(SCREENS)(
    "Given $screen, when the settle-up is saved, then it says you are square until Done",
    async ({ openIt, button: name }) => {
      const page = await openIt();
      await press(page, name);
      await press(page, "Dani paid me $310.00");
      const square = page.text();

      await press(page, "Done");

      expect(square).toContain("You and Dani are square");
      expect(page.text()).not.toContain("are square");
    },
  );

  it.each(SCREENS)(
    "Given $screen, when the send fails, then nothing says square",
    async ({ openIt, button: name }) => {
      api.routes.closeSettlement = FAILS.failed;
      const page = await openIt();
      await press(page, name);

      await press(page, "Dani paid me $310.00");

      expect(page.has("SheetPage")).toBe(true);
      expect(page.text()).not.toContain("are square");
    },
  );
});

describe("permissions", () => {
  it.each(SCREENS)(
    "Given $screen for a person without `settlement.manage`, when the balances are old, then the saved line shows and no button",
    async ({ openIt, button: name }) => {
      seen.businesses = { [A]: OWNER.filter((action) => action !== "settlement.manage") };
      const page = await openIt();

      await getOld({ offline: false, answer: FAILS.failed });

      expect(page.text()).toMatch(saved("Couldn't refresh"));
      expect(button(page, name)).toBeUndefined();
    },
  );

  it("Given two businesses, when only one's balances can't be read, then only that one's Settle up is off", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    const carlos = good({ balances: [balanceOf(CARLOS, "Carlos", -900)] });
    let isAOld = false;
    const answer = ({ query }: { query?: Record<string, string> }) =>
      query?.businessId === B ? carlos : isAOld ? FAILS.failed() : daniOwes();
    api.routes.listBalances = answer;
    const page = await open(MoneyRoute);

    isAOld = true;
    await readAgain();

    expect(isOn(page, "Settle up with Dani")).toBe(false);
    expect(isOn(page, "Settle up with Carlos")).toBe(true);
    expect(page.text().match(/Saved \d/g)).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-27-2200-money-pages
describe("one tech's balance", () => {
  const openTech = () => open(TechBalanceRoute, { businessId: A, techId: DANI });

  it("Given a tech who owes, then the page has who owes, the amount, how many jobs, and Settle up", async () => {
    const page = await openTech();

    expect(page.parts("AmountCard")).toEqual([
      expect.objectContaining({ amount: "$310.00", line: expect.stringContaining("6 jobs") }),
    ]);
    expect(page.canPress("Settle up")).toBe(true);
  });

  it("Given a balance of $0, or a person who may not settle up, then no Settle up", async () => {
    api.routes.listBalances = () => daniOwes(0);
    const even = (await openTech()).canPress("Settle up");
    api.routes.listBalances = () => daniOwes();
    seen.businesses = { [A]: ["balance.view_own", "balance.view_all"] };
    const viewer = (await openTech()).canPress("Settle up");

    expect([even, viewer]).toEqual([false, false]);
  });
});
