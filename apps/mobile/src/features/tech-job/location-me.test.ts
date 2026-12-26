// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802), "Phone": the location rows of Me and the page
// they open. The real parts run on the stand-in screen.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backToFront, leave, open, seen, settle, start } from "../../../test/screen.fake";
import LocationRoute from "../../app/location/[businessId]";
import { LocationRows } from "./components/LocationRows";
import { A, B } from "./fake-today";

const phone = vi.hoisted(() => ({ status: "granted", ask: "granted", asked: 0 }));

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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
// The door of the feature loads native parts: only the page is needed.
vi.mock("../tech-job", async () => vi.importActual<object>("./screens/LocationScreen"));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: {
    status: async () => phone.status,
    ask: async () => {
      phone.asked += 1;
      phone.status = phone.ask;
      return phone.ask;
    },
    current: async () => null,
    recent: async () => null,
  },
}));

const ROW = "Location for Key Pro";
const noteOf = (businessId: string) => `jovi.location.${seen.userId}.${businessId}`;
const openRows = () => open(() => jsx(LocationRows, {}));

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  Object.assign(phone, { status: "granted", ask: "granted", asked: 0 });
  seen.names = [
    { id: A, name: "Key Pro", locationOn: true },
    { id: B, name: "Bob Locks", locationOn: false },
  ];
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Me", () => {
  it("Given one business that has location on and one that has not, then only the first has a row, which opens its page", async () => {
    const me = await openRows();

    expect(me.rows().map(({ title }) => title)).toEqual([ROW]);
    expect(me.row(ROW)?.value).toBe("Not shared");
    await me.press(ROW);
    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/location/[businessId]", params: { businessId: A } }],
    ]);
  });

  it("Given a yes, then the row says Shared, until the phone's own settings say no", async () => {
    seen.kept.set(noteOf(A), "yes.0");
    const me = await openRows();
    const before = me.row(ROW)?.value;
    phone.status = "denied";
    await backToFront("app");
    await settle();

    expect([before, me.row(ROW)?.value]).toEqual(["Shared", "Not shared"]);
  });
});

describe("the page from Me", () => {
  const openPage = () => open(LocationRoute, { businessId: A });

  it("Given a no before, when Continue is pressed, then the phone is asked, the yes is kept and the page closes", async () => {
    seen.kept.set(noteOf(A), "no");
    const page = await openPage();
    await page.press("Continue");

    expect(phone.asked).toBe(1);
    expect(seen.kept.get(noteOf(A))).toMatch(/^yes\./);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given a yes before, when Don't share is pressed, then the no is kept and the phone is not asked", async () => {
    seen.kept.set(noteOf(A), "yes.0");
    const page = await openPage();
    await page.press("Don't share");

    expect(phone.asked).toBe(0);
    expect(seen.kept.get(noteOf(A))).toBe("no");
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given the phone refuses, then the page says location is off; Continue without counts as no", async () => {
    phone.ask = "denied";
    const page = await openPage();
    await page.press("Continue");
    const words = page.words();
    await page.press("Continue without");

    expect(words).toContain("Location is off");
    expect(seen.kept.get(noteOf(A))).toBe("no");
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given the phone refuses, when Open Settings is pressed, then the page closes and the yes stays", async () => {
    phone.ask = "denied";
    const page = await openPage();
    await page.press("Continue");
    await page.press("Open Settings");

    expect(seen.openSettings).toHaveBeenCalledTimes(1);
    expect(seen.kept.get(noteOf(A))).toMatch(/^yes\./);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it("Given a business that has it off, or is not read yet, then the page asks nothing", async () => {
    seen.names = [{ id: A, name: "Key Pro", locationOn: false }];
    const off = (await openPage()).canPress("Continue");
    await leave();
    seen.names = undefined;

    expect([off, (await openPage()).canPress("Continue")]).toEqual([false, false]);
  });
});
