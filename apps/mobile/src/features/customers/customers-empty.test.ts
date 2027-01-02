// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Empty, first day and error pages on the phone" (B937).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { CustomersScreen } from "./screens/CustomersScreen";

vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../search", async () => (await import("../../../test/screen.fake")).search());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const grace = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: A,
  name: "Grace Kim",
  phone: "+12025550308",
  address: null,
  jobCount: 1,
  lastJob: null,
};
let api: ReturnType<typeof fakeRoutes>;
beforeEach(async () => {
  await start("2026-12-28T16:00:00.000Z");
  seen.businesses = { [A]: ["customer.view", "job.create", "job.view_all"] };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/New_York" }),
    searchCustomers: () => good({ items: [], total: 0, nextCursor: null }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given no customer yet, then a door says how the first one comes, with New job; a search nobody fits has the torch", async () => {
  const page = await open(CustomersScreen);
  expect(page.parts("ThingCard")).toMatchObject([
    { thing: "customers", title: "Your first customer shows here" },
  ]);
  expect(page.canPress("New job")).toBe(true);
  await leave();

  api.routes.searchCustomers = ({ body }) =>
    good({ items: body?.q ? [] : [grace], total: body?.q ? 0 : 1, nextCursor: null });
  const search = await open(CustomersScreen);
  await search.type("Name, phone or address", "zed");
  await settle(300);
  expect(search.parts("ThingCard")).toMatchObject([
    { thing: "search", title: "No customers match" },
  ]);
});

it("Given the list didn't load, then it is on us; given no connection, then a line says it", async () => {
  api.routes.searchCustomers = () => bad("internal_error", 500);
  const failed = await open(CustomersScreen);
  await settle(5000);
  expect(failed.parts("NotLoaded")).toMatchObject([{ title: "Your customers" }]);
  await leave();

  api.routes.searchCustomers = () => bad("service_unavailable");
  seen.offline = true;
  const offline = await open(CustomersScreen);
  await settle(5000);
  expect(offline.parts("NotLoaded")).toEqual([]);
  expect(offline.words()).toContain("You're offline");
});
