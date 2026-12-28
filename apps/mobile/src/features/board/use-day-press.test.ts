// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner, B899): what a press on Today does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { A, type Answer, kevins, MIKE_PHONE, NOW, noAnswer, ok } from "../../../test/board.fake";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import type { DayPress } from "./day-look";
import { useDayPress } from "./hooks/use-day-press";

const phone = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", () => ({
  api: { call: phone.call },
  valueOrThrow: (answer: Answer) => {
    if (answer.ok) return answer.value;
    throw new Error(answer.error.code);
  },
}));

const onJob = vi.fn();
const onAct = vi.fn();
async function pressed(what: DayPress) {
  const held: { does?: ReturnType<typeof useDayPress> } = {};
  const page = await open(() => {
    held.does = useDayPress(A, onJob, onAct);
    return held.does.problem;
  });
  held.does?.press(what);
  await settle();
  return page.words();
}
const customer = (value: string | null) => ok({ job: { customer: { phone: value } } });

beforeEach(() => start(NOW.toISOString()));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("a press on Today", () => {
  it("Given Call customer, then the number is read from that one job, and called", async () => {
    phone.call.mockResolvedValue(customer(MIKE_PHONE));
    expect(await pressed({ callCustomerOf: kevins.id })).toEqual([]);
    expect(phone.call).toHaveBeenLastCalledWith(expect.anything(), {
      params: { jobId: kevins.id },
      query: { businessId: A },
    });
    expect(seen.openUrl).toHaveBeenCalledWith(`tel:${MIKE_PHONE}`);
  });

  it("Given no number is saved, or no answer came, then a sentence says so and nothing is called", async () => {
    phone.call.mockResolvedValue(customer(null));
    expect(await pressed({ callCustomerOf: kevins.id })).toEqual([
      "No phone number is saved for this customer.",
    ]);
    await leave();
    phone.call.mockResolvedValue(noAnswer);
    expect(await pressed({ callCustomerOf: kevins.id })).toHaveLength(1);
    expect(seen.openUrl).not.toHaveBeenCalled();
  });

  it("Given a page or a job with none, then the page opens, or what can be done with the job", async () => {
    await pressed({ href: "/jobs" as never });
    expect(seen.router.push).toHaveBeenCalledWith("/jobs");
    await pressed({ job: kevins });
    expect(onJob).toHaveBeenCalledWith(kevins);
  });

  it("Given a next step or Do it now, then Today does it", async () => {
    const move = { businessId: A, jobId: kevins.id, to: "arrived" as const, address: null };
    await pressed({ move });
    expect(onAct).toHaveBeenCalledWith({ move });
  });
});
