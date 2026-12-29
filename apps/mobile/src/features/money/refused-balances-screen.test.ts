// Spec: agent-os/specs/2026-12-26-1510-phone-money-refused (B731): Money, a tech's balance and a person's own
// balance drop what the API refuses. The real routes, screens and hooks run on a fake API.
// Also agent-os/specs/2026-12-26-1915-phone-refusal-leftovers (B743): lines left before their refusal lands.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { type ListedBalance, listBalances, listLedgerEntries } from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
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
const settleUp = vi.hoisted(() => ({ weekday: undefined as number | undefined }));
vi.mock("../business-settings", () => ({ useSettleUpWeekday: () => settleUp.weekday }));

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const REFUSED = "You can't see balances here any more.";

/** Every way the API says the person may no longer see it. */
const REFUSALS = [
  ["not_found", 404],
  ["permission_denied", 403],
  ["no_business", 403],
] as const;
const refuse = () => bad("permission_denied", 403);
const offline = () => bad("service_unavailable");
const failed = () => bad("internal_error", 500);
const NO_ANSWERS = [
  { way: "has no network", isOffline: true, answer: offline },
  { way: "gets a 500", isOffline: false, answer: failed },
];

const balanceOf = (techId: string, techName: string, balanceCents: number): ListedBalance => ({
  techId,
  techName,
  balanceCents,
  jobs: 6,
  settledAt: null,
});
/** Throws when the API could not send it. */
const balances = (...rows: ListedBalance[]) =>
  good(listBalances.response.schema.parse({ balances: rows }));
const daniOwes = (cents = -31_000) => balances(balanceOf(DANI, "Dani", cents));

const line = (n: number, jobTypeName: string, cents: number) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000e${n}`,
  techId: DANI,
  jobId: null,
  kind: "job",
  cents,
  createdBy: null,
  createdAt: "2026-12-21T16:00:00.000Z",
  reason: null,
  jobTypeName,
  jobNumber: null,
  pay: null,
});
const linesPage = (items: ReturnType<typeof line>[], nextCursor: string | null = null) =>
  good(listLedgerEntries.response.schema.parse({ items, nextCursor }));
const LINES = ["Rekey", "$42.00", "Lockout", "$17.00"];
const twoLines = () => linesPage([line(1, "Rekey", 4_200), line(2, "Lockout", -1_700)]);

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    listBalances: () => daniOwes(),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobsToSettle: failed,
    listLedgerEntries: twoLines,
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

const openTech = () => open(TechBalanceRoute, { businessId: A, techId: DANI });
const SCREENS = [
  {
    screen: "Money",
    openIt: () => open(MoneyRoute),
    button: "Settle up with Dani",
    // The total and the row, and the way to the list behind them.
    holds: ["Techs owe you", "Dani", "$310.00", "Jobs to settle"],
  },
  {
    screen: "a tech's balance",
    openIt: openTech,
    button: "Settle up",
    holds: ["Dani", "$310.00", ...LINES, "Settle up"],
  },
];
const NAMES = ["Dani", "$310.00"];

/** A read while the screen stays, also under an open check. */
async function readAgain() {
  void (seen.client as QueryClient).invalidateQueries();
  await settle();
}
/** This read gives this answer from now on, and the screen reads again. */
async function answerWith(id: string, answer: (typeof api.routes)[string]) {
  api.routes[id] = answer;
  await readAgain();
}

/** Every read fails the same way from now on, and the screen reads again. */
async function loseAll({ isOffline, answer }: { isOffline: boolean; answer: () => unknown }) {
  seen.offline = isOffline;
  for (const id of Object.keys(api.routes)) api.routes[id] = answer;
  await readAgain();
}
const noNetwork = () => loseAll({ isOffline: true, answer: offline });

/** Which of these texts are on the page: all of them before, none after a refusal. */
const shown = (page: Page, texts: readonly string[]) =>
  texts.filter((text) => page.text().includes(text));
/** The button a person presses, by its words or its spoken name. */
const button = (page: Page, name: string) =>
  page
    .all()
    .find(
      ({ type, props, kids }) =>
        ["Action", "Button", "TextLink"].includes(type) &&
        (props["aria-label"] === name || kids.includes(name)),
    )?.props;
async function press(page: Page, name: string) {
  const found = button(page, name);
  if (!found) throw new Error(`no button "${name}": ${page.text()}`);
  if (!found.disabled) (found.onPress as () => void)();
  await settle();
}

describe("Money and a tech's balance", () => {
  // Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B820)
  it("Given an owner who may read the settle-up day, then a tech's balance has it under the name, and nobody else does", async () => {
    settleUp.weekday = 5;
    seen.businesses = { [A]: [...OWNER, "business.manage"] };
    const page = await openTech();
    const [header] = page.parts("TabPage");
    const words = page.words();
    seen.businesses = { [A]: OWNER };
    const other = await openTech();
    settleUp.weekday = undefined;

    expect(header).toMatchObject({
      title: "Dani",
      subtitle: "Settle-up day is Friday",
    });
    expect(words).toContain("Owes you");
    expect(other.text()).not.toContain("Settle-up day");
  });

  it.each(SCREENS.flatMap((one) => REFUSALS.map(([code, status]) => ({ ...one, code, status }))))(
    "Given balances on $screen, when the next read is refused ($code), then the names and amounts are gone, and the refused line and Try again show",
    async ({ openIt, holds, code, status }) => {
      const page = await openIt();
      const before = shown(page, holds);

      await answerWith("listBalances", () => bad(code, status));

      expect(before).toEqual(holds);
      expect(shown(page, holds)).toEqual([]);
      expect(page.text()).toContain(REFUSED);
      expect(button(page, "Try again")).toBeDefined();
    },
  );

  it.each(SCREENS.flatMap((one) => NO_ANSWERS.map((way) => ({ ...one, ...way }))))(
    "Given refused balances on $screen, when the next read $way, then no name or amount comes back",
    async ({ openIt, holds, ...way }) => {
      const page = await openIt();
      const before = shown(page, holds);
      await answerWith("listBalances", refuse);

      await loseAll(way);

      expect(before).toEqual(holds);
      expect(shown(page, holds)).toEqual([]);
    },
  );

  it.each(SCREENS)(
    "Given refused balances on $screen, when Try again is answered, then the balances show again",
    async ({ openIt }) => {
      const page = await openIt();
      await answerWith("listBalances", refuse);
      const refused = shown(page, NAMES);

      api.routes.listBalances = () => daniOwes(-500);
      await press(page, "Try again");

      expect(refused).toEqual([]);
      expect(shown(page, ["Dani", "$5.00"])).toEqual(["Dani", "$5.00"]);
      expect(page.text()).not.toContain(REFUSED);
    },
  );

  it.each(SCREENS)(
    "Given an open $button, when the balances are refused, then the check closes, nothing is sent, and it stays closed when the balances are back",
    async ({ openIt, button: name }) => {
      const page = await openIt();
      await press(page, name);
      const wasOpen = page.has("SheetPage");

      await answerWith("listBalances", refuse);
      const isOpenRefused = page.has("SheetPage");
      await answerWith("listBalances", () => daniOwes());

      expect(wasOpen).toBe(true);
      expect(isOpenRefused).toBe(false);
      expect(page.has("SheetPage")).toBe(false);
      expect(button(page, name)).toBeDefined();
      expect(api.asked("closeSettlement")).toEqual([]);
    },
  );

  it.each(SCREENS)(
    "Given a settle note that names a tech on $screen, when the balances are refused, then the note is gone",
    async ({ openIt, button: name }) => {
      const NOTE = "The settle-up with Dani didn't go through";
      const sent = held();
      api.routes.closeSettlement = sent.route;
      const page = await openIt();
      await press(page, name);
      await press(page, "Dani paid me $310.00");
      await press(page, "Cancel");
      sent.answer(failed());
      await settle();
      const before = page.text();

      await answerWith("listBalances", refuse);
      const refused = page.text();
      await answerWith("listBalances", () => daniOwes());

      expect(before).toContain(NOTE);
      expect(refused).not.toContain(NOTE);
      expect(page.text()).not.toContain(NOTE);
    },
  );

  it.each(SCREENS)(
    "Given a settle-up on its way on $screen, when the balances are refused, its answer fails and the balances are back, then no note comes back with them",
    async ({ openIt, button: name }) => {
      const sent = held();
      api.routes.closeSettlement = sent.route;
      const page = await openIt();
      await press(page, name);
      await press(page, "Dani paid me $310.00");
      await answerWith("listBalances", refuse);
      sent.answer(failed());
      await settle();

      await answerWith("listBalances", () => daniOwes());

      expect(shown(page, NAMES)).toEqual(NAMES);
      expect(page.text()).not.toContain("settlement with Dani");
      expect(page.has("SheetPage")).toBe(false);
    },
  );

  it.each(
    SCREENS.flatMap((one) => [
      { ...one, how: "settled", answer: () => good({ settlement: {} }) },
      { ...one, how: "failed", answer: failed },
      { ...one, how: "without a network", answer: offline },
    ]),
  )(
    "Given a settle-up on its way on $screen, when the balances are refused and its answer then lands ($how), then no name or amount shows",
    async ({ openIt, button: name, answer }) => {
      const sent = held();
      api.routes.closeSettlement = sent.route;
      const page = await openIt();
      await press(page, name);
      await press(page, "Dani paid me $310.00");
      const onItsWay = api.asked("closeSettlement").length;
      await answerWith("listBalances", refuse);

      sent.answer(answer());
      await settle();

      expect(onItsWay).toBe(1);
      expect(shown(page, NAMES)).toEqual([]);
      expect(page.has("SheetPage")).toBe(false);
    },
  );
});

describe("lines and a person's own balance", () => {
  it.each(REFUSALS)(
    "Given a tech's lines, when they are refused (%s), then every line is gone and the refused line and Try again show",
    async (code, status) => {
      const page = await openTech();
      const before = shown(page, LINES);

      await answerWith("listLedgerEntries", () => bad(code, status));

      expect(before).toEqual(LINES);
      expect(shown(page, LINES)).toEqual([]);
      expect(page.text()).toContain("You can't see these lines any more.");
      expect(page.text()).not.toContain(REFUSED);
      expect(button(page, "Try again")).toBeDefined();
    },
  );

  it("Given two pages of lines, when Show more is refused for the third, then the first two are gone too", async () => {
    const pages: Record<string, () => unknown> = {
      first: () => linesPage([line(1, "Rekey", 4_200)], "second"),
      second: () => linesPage([line(2, "Lockout", -1_700)], "third"),
      third: refuse,
    };
    api.routes.listLedgerEntries = ({ query }) => pages[query?.cursor ?? "first"]?.();
    const page = await openTech();
    await press(page, "Show more");
    const before = shown(page, LINES);

    await press(page, "Show more");

    expect(before).toEqual(LINES);
    expect(api.asked("listLedgerEntries").at(-1)?.query?.cursor).toBe("third");
    expect(shown(page, LINES)).toEqual([]);
  });

  it("Given refused lines, when the next read has no network, then no line comes back", async () => {
    const page = await openTech();
    const before = shown(page, LINES);
    await answerWith("listLedgerEntries", refuse);

    await noNetwork();

    expect(before).toEqual(LINES);
    expect(shown(page, LINES)).toEqual([]);
  });

  it("Given two techs' lines read before, when one tech's are refused, then the other's page shows no line with no network", async () => {
    api.routes.listBalances = () =>
      balances(balanceOf(DANI, "Dani", -31_000), balanceOf(CARLOS, "Carlos", -9_000));
    const openCarlos = () => open(TechBalanceRoute, { businessId: A, techId: CARLOS });
    const before = shown(await openCarlos(), LINES);
    await leave();
    await openTech();
    await answerWith("listLedgerEntries", refuse);
    await leave();

    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    const other = await openCarlos();

    expect(before).toEqual(LINES);
    expect(other.text()).toContain("Carlos");
    expect(shown(other, LINES)).toEqual([]);
  });

  it("Given two techs' lines read before, when one tech's are asked again, the screen is left and the refusal then lands, then the other tech's page shows no line with no network", async () => {
    api.routes.listBalances = () =>
      balances(balanceOf(DANI, "Dani", -31_000), balanceOf(CARLOS, "Carlos", -9_000));
    const openCarlos = () => open(TechBalanceRoute, { businessId: A, techId: CARLOS });
    const before = shown(await openCarlos(), LINES);
    await leave();
    await openTech();
    await leave();
    const late = held();
    api.routes.listLedgerEntries = late.route;
    await openTech();
    const lastTech = api.asked("listLedgerEntries").at(-1)?.query?.techId;
    await leave();

    late.answer(refuse());
    await settle();
    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    const other = await openCarlos();

    expect(before).toEqual(LINES);
    expect(lastTech).toBe(DANI);
    expect(other.text()).toContain("Carlos");
    expect(shown(other, LINES)).toEqual([]);
  });

  it.each(REFUSALS)(
    "Given a person's own balance card, when its balance is refused (%s), then the amount and the lines are gone, also after a next read with no network",
    async (code, status) => {
      const holds = ["The business owes you", "$63.00", ...LINES];
      seen.businesses = { [A]: ["balance.view_own"] };
      api.routes.listBalances = () => balances(balanceOf(seen.userId, "Me", 6_300));
      const page = await open(MoneyRoute);
      const before = shown(page, holds);

      await answerWith("listBalances", () => bad(code, status));
      const refused = page.text();
      const afterRefusal = shown(page, holds);
      await noNetwork();

      expect(before).toEqual(holds);
      expect(afterRefusal).toEqual([]);
      expect(refused).toContain(REFUSED);
      expect(shown(page, holds)).toEqual([]);
    },
  );
});

describe("unchanged", () => {
  const OWN = {
    screen: "the own balance card",
    openIt: () => {
      seen.businesses = { [A]: ["balance.view_own"] };
      api.routes.listBalances = () => balances(balanceOf(seen.userId, "Me", 6_300));
      return open(MoneyRoute);
    },
    holds: ["The business owes you", "$63.00", ...LINES],
  };
  it.each([...SCREENS, OWN].flatMap((one) => NO_ANSWERS.map((way) => ({ ...one, ...way }))))(
    "Pin: given $screen with data, when a read $way, then the data stays as today",
    async ({ openIt, holds, ...way }) => {
      const page = await openIt();
      const before = shown(page, holds);

      await loseAll(way);

      expect(before).toEqual(holds);
      expect(shown(page, holds)).toEqual(holds);
    },
  );
});

describe("permissions", () => {
  it("Given two businesses on Money, when A's balances are refused, then only A's names and amounts go and B can still settle", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    let isARefused = false;
    api.routes.listBalances = ({ query }) => {
      if (query?.businessId === B) return balances(balanceOf(CARLOS, "Carlos", -900));
      return isARefused ? refuse() : daniOwes();
    };
    const page = await open(MoneyRoute);
    const before = shown(page, [...NAMES, "Carlos", "$9.00"]);

    isARefused = true;
    await readAgain();
    const after = shown(page, [...NAMES, "Carlos", "$9.00"]);
    await press(page, "Settle up with Carlos");
    await press(page, "Carlos paid me $9.00");

    expect(before).toEqual([...NAMES, "Carlos", "$9.00"]);
    expect(after).toEqual(["Carlos", "$9.00"]);
    expect(api.asked("closeSettlement")).toEqual([
      {
        body: { businessId: B, techId: CARLOS, seenBalanceCents: -900 },
        idempotencyKey: expect.any(String),
      },
    ]);
  });
});
