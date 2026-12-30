// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939): "Question a line" as a sheet. Its words and
// what Send does: question-line.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, settle, start } from "../../../test/screen.fake";
import { QuestionLineScreen } from "./screens/QuestionLineScreen";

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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const LINE = {
  jobId: JOB,
  businessName: "Bright Home Services",
  jobNumber: 1042,
  jobTypeName: "Lockout",
  amountCents: 15000,
  techPercent: 35,
  lineCents: -9750,
  ownerName: "Sam",
  openFixRequest: null,
};

beforeEach(async () => {
  await start("2026-12-29T15:00:00.000Z");
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

async function openSheet(line: object = LINE) {
  const calls = fakeRoutes({ getJobLine: () => good({ line }), createFixRequest: () => good({}) });
  const page = await open(() => jsx(QuestionLineScreen, {}), {
    businessId: A,
    jobId: JOB,
  });
  await settle();
  return { calls, page };
}

it("Given a line, then the sheet says the job in one sentence and sends the reason and what it should be", async () => {
  const { calls, page } = await openSheet();
  expect(page.parts("BottomSheet")[0]).toMatchObject({
    title: "What is wrong here?",
    body: "Lockout #1042, closed at $150.00. You give $97.50.",
  });
  expect(page.button("Send to Sam")?.disabled).toBe(true);

  await page.press("Wrong price");
  expect(page.row("Wrong price")?.picked).toBe(true);
  const field = page.parts("InputRow")[0] as { label: string; onChangeText: (v: string) => void };
  expect(field.label).toBe("What should it be?");
  field.onChangeText("It was $130.");
  await settle();
  await page.press("Send to Sam");

  expect(calls.asked("createFixRequest")[0]?.body).toEqual({
    businessId: A,
    reason: "wrong_price",
    note: "It was $130.",
  });
});

it("Given it was asked already, then the sheet shows it and nothing can change", async () => {
  const { page } = await openSheet({
    ...LINE,
    openFixRequest: { reason: "not_my_job", note: "Dana did it" },
  });
  expect(page.row("Not my job")).toMatchObject({ picked: true, disabled: true });
  expect(page.parts("InputRow")[0]).toMatchObject({ value: "Dana did it", readOnly: true });
  expect(page.button("Sent to Sam")?.disabled).toBe(true);
});
