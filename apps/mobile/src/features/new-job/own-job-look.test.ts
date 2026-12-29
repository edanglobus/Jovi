// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "New job on the phone" (B907): a tech's Add a job. The rules
// under it: own-job.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addButton,
  B,
  BRIGHT,
  C,
  COAST,
  DANI,
  fake,
  fillJob,
  NOW,
  openSheet as openAddJob,
  resetPhone,
  TECH,
} from "./fake-add-job";

vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
vi.mock(
  "@tanstack/react-query",
  async () => (await import("../../testing/fake-screen")).reactQuery,
);
vi.mock("@jovi/ui", async () => (await import("../../testing/fake-screen")).ui);
vi.mock("react-native", async () => (await import("../../testing/fake-screen")).reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../testing/fake-screen")).safeArea,
);
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../auth", async () => (await import("./fake-add-job")).auth);
vi.mock("../shell", async () => (await import("./fake-add-job")).shell);
vi.mock("../my-schedule", async () => (await import("./fake-add-job")).mySchedule);
vi.mock("expo-router", async () => (await import("./fake-add-job")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-add-job")).expoCrypto);
vi.mock("./components/TimePicker", async () => (await import("./fake-add-job")).timePicker);

const openSheet = () => openAddJob(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  resetPhone();
  fake.signIn(DANI, { [B]: TECH, [C]: TECH });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a tech's Add a job", () => {
  it("Given it opens, then phone, name and address are fields at once, there is no search, and Cancel closes it", async () => {
    const screen = await openSheet();
    await screen.press(BRIGHT);

    expect(["Phone", "Name", "Address"].map((one) => screen.value(one))).toEqual(["", "", ""]);
    expect(screen.words()).not.toContain("Search again");
    expect(fake.calls("searchCustomers")).toEqual([]);
    await screen.press("Cancel");
    expect(fake.closes).toHaveLength(1);
  });

  it("Given 4:00 PM is pressed, when the business changes to one in another zone, then it is 4:00 PM there", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press("Today, 4:00 PM");

    await screen.press("Change");
    await screen.press(COAST);
    await screen.press("Rekey");
    await screen.press(addButton(COAST));

    expect(fake.bodies("addOwnJob")[0]).toMatchObject({
      scheduledAt: "2026-12-25T00:00:00.000Z",
    });
  });
});
