// Spec: agent-os/specs/2026-12-27-0200-phone-getting-around (B820): the way back on real pages.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, leave, never, open, type Page, seen, start } from "../../../test/screen.fake";
import CalendarRoute from "../../app/(tabs)/calendar";
import TechBalanceRoute from "../../app/balances/[businessId]/[techId]";
import BusinessRoute from "../../app/business/[businessId]";
import CustomersRoute from "../../app/customers";
import HelpRoute from "../../app/help";
import HistoryRoute from "../../app/history";
import MonthRoute from "../../app/history/[month]";
import JobTypesRoute from "../../app/job-types/[businessId]";
import PastJobRoute from "../../app/past-job/[jobId]";
import QuestionLineRoute from "../../app/question-line/[jobId]";
import SettleUpsRoute from "../../app/settle-ups";
import SettleUpRoute from "../../app/settle-ups/[settlementId]";
import MySettleUpsRoute from "../../app/settle-ups/mine";
import TeamRoute from "../../app/team/[businessId]";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("expo-secure-store", async () =>
  (await import("../../../test/screen.fake")).expoSecureStore(),
);
vi.mock("expo-constants", () => ({ default: { expoConfig: { version: "1.0.0" } } }));
vi.mock("@react-native-community/datetimepicker", () => ({ default: () => null }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  onAccountWipe: () => undefined,
  useBusinessName: () => null,
  useBusinessNames: () => [],
}));
// Its door requires the screen on first render, which node can't.
vi.mock("../past-job", async () => ({
  ...(await vi.importActual<object>("../past-job/past-job")),
  ...(await vi.importActual<object>("../past-job/screens/PastJobScreen")),
}));
vi.mock("../invoices", () => ({ InvoiceCard: () => null }));
vi.mock("../brand", () => ({ Mascot: "Mascot", MascotPeek: "MascotPeek" }));
vi.mock("../help/hooks/use-help", () => ({
  useHelp: () => ({ view: { questions: [], legal: [], feedback: {}, email: "", version: "" } }),
}));
vi.mock("../help/components/ContactCard", () => ({ ContactCard: () => null }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const ONE = "0193b6a0-7c00-7000-8000-0000000000a1";
const OWNER = [
  "balance.view_own",
  "balance.view_all",
  "settlement.manage",
  "business.manage",
  "job.view_all",
  "customer.view",
];
const TECH = ["balance.view_own"];

type Row = {
  page: string;
  route: () => unknown;
  params?: Record<string, string>;
  /** What the person may do here; left out: an owner. */
  actions?: string[];
  title: string | null;
  parent: string;
  href: unknown;
};
const PAGES: Row[] = [
  { page: "History", route: HistoryRoute, title: "History", parent: "Money", href: "/money" },
  {
    page: "a month",
    route: MonthRoute,
    params: { month: "2026-11" },
    title: "November 2026",
    parent: "History",
    href: { pathname: "/history" },
  },
  {
    page: "Settle-ups",
    route: SettleUpsRoute,
    title: "Settle-ups",
    parent: "Money",
    href: "/money",
  },
  {
    page: "One settle-up",
    route: SettleUpRoute,
    params: { settlementId: ONE },
    title: "Settle-up",
    parent: "Settle-ups",
    href: "/settle-ups",
  },
  {
    page: "a tech's own settle-up",
    route: SettleUpRoute,
    params: { settlementId: ONE, businessId: A, side: "tech" },
    actions: TECH,
    title: "Settle-up",
    parent: "My settle-ups",
    href: "/settle-ups/mine",
  },
  {
    page: "My settle-ups",
    route: MySettleUpsRoute,
    actions: TECH,
    title: "My settle-ups",
    parent: "Money",
    href: "/money",
  },
  {
    page: "a tech's balance",
    route: TechBalanceRoute,
    params: { businessId: A, techId: ONE },
    title: "Balance",
    parent: "Money",
    href: "/money",
  },
  {
    page: "Question a line",
    route: QuestionLineRoute,
    params: { businessId: A, jobId: ONE },
    title: "Question a line",
    parent: "Money",
    href: "/money",
  },
  {
    page: "Past job",
    route: PastJobRoute,
    params: { businessId: A, jobId: ONE },
    title: "Past job",
    parent: "Jobs",
    href: "/jobs",
  },
  {
    page: "Job types",
    route: JobTypesRoute,
    params: { businessId: A },
    title: "Job types",
    parent: "Business",
    href: `/business/${A}`,
  },
  { page: "Help", route: HelpRoute, title: "Help", parent: "Settings", href: "/me" },
  {
    page: "Business",
    route: BusinessRoute,
    params: { businessId: A },
    title: null,
    parent: "Settings",
    href: "/me",
  },
  {
    page: "Team",
    route: TeamRoute,
    params: { businessId: A },
    title: "Team",
    parent: "Business",
    href: `/business/${A}`,
  },
  {
    page: "Calendar",
    route: CalendarRoute,
    actions: [...OWNER, "job.create"],
    title: null,
    parent: "Jobs",
    href: "/jobs",
  },
  { page: "Customers", route: CustomersRoute, title: "Customers", parent: "Settings", href: "/me" },
];

const frame = (page: Page) =>
  page.parts("TabPage")[0] as
    | { title: string; back: { label: string; onPress(): void } }
    | undefined;

beforeEach(async () => {
  await start("2026-12-27T10:00:00.000Z");
  // Nothing answers: each page is in its first state, which has the same header.
  fakeRoutes({});
  seen.api = never;
});
afterEach(async () => {
  await leave();
  seen.under = [];
  seen.behind = true;
  vi.useRealTimers();
});

describe.each(PAGES)("$page", ({ route, params, actions, title, parent, href }) => {
  const openIt = () => {
    seen.businesses = { [A]: actions ?? OWNER };
    return open(route, params ?? {});
  };

  it("Given it was opened from Insights, then it has the shared header with its title, and Back says Insights and goes back", async () => {
    seen.under = ["insights/index"];
    const page = await openIt();

    expect(frame(page)?.back.label).toBe("Insights");
    if (title) expect(frame(page)?.title).toBe(title);
    // The boxed one of before; Calendar's bare arrow is the week before.
    const boxed = page.parts("IconButton").filter(({ look }) => look !== "bare");
    expect(boxed.map(({ icon }) => icon)).not.toContain("chevron-back");
    frame(page)?.back.onPress();
    expect(seen.router.back).toHaveBeenCalledOnce();
  });

  it("Given nothing behind it, then Back has its parent's name and opens it", async () => {
    seen.behind = false;
    const page = await openIt();

    expect(frame(page)?.back.label).toBe(parent);
    frame(page)?.back.onPress();
    expect(seen.router.replace).toHaveBeenCalledWith(href);
  });
});
