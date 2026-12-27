// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328). The acceptance lines run through each app
// (mobile features/help/help.test.ts, web settings/pages/help-page.dom.test.tsx); here is what a
// screen can't show.
import { describe, expect, it } from "vitest";
import type { ApiClient } from "./contract/client";
import { createFeedbackSteps } from "./feedback-steps";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

function setUp(answer: () => unknown) {
  const keys: (string | undefined)[] = [];
  let made = 0;
  const steps = createFeedbackSteps({
    api: {
      call: (async (_: unknown, input: { idempotencyKey?: string }) => {
        keys.push(input.idempotencyKey);
        return answer();
      }) as unknown as ApiClient["call"],
    },
    screen: "me/help",
    appVersion: "1.0.0",
    device: "iPhone",
    newKey: () => {
      made += 1;
      return `key-${made}`;
    },
  });
  return { steps, keys };
}

describe("Send feedback steps (B328)", () => {
  it.each([
    [
      "a 201 we can't read",
      () => ({ ok: false, status: 201, error: { code: "internal_error", message: "" } }),
    ],
    [
      "a call that throws",
      () => {
        throw new Error("keychain");
      },
    ],
  ])("Given %s, then it may have been sent, and the text stays", async (_, answer) => {
    const { steps } = setUp(answer);
    steps.setText("Hello");

    await steps.send(A);

    expect(steps.state()).toMatchObject({ step: "unknown", text: "Hello", canSend: true });
  });

  it("Given a lost answer, when the same text goes to another business, then it has a new key", async () => {
    const { steps, keys } = setUp(() => ({
      ok: false,
      error: { code: "service_unavailable", message: "" },
    }));
    steps.setText("Hello");

    await steps.send(A);
    await steps.send(B);

    expect(keys).toEqual(["key-1", "key-2"]);
  });

  it("Given config has no API URL, when Send is pressed, then it is `failed`: nothing was sent", async () => {
    const { steps } = setUp(() => ({
      ok: false,
      isUnsent: true,
      error: { code: "service_unavailable", message: "No API URL in config" },
    }));
    steps.setText("Hello");

    await steps.send(A);

    expect(steps.state()).toMatchObject({ step: "failed", text: "Hello", canSend: true });
  });

  // A guard: the key half holds today.
  it("Given a 5xx, when the same text is sent again, then it has the same Idempotency-Key", async () => {
    const answers = [
      { ok: false, status: 503, error: { code: "service_unavailable", message: "" } },
      { ok: true, value: {} },
    ];
    const { steps, keys } = setUp(() => answers.shift());
    steps.setText("Hello");

    await steps.send(A);
    const afterFailure = steps.state();
    await steps.send(A);

    expect(afterFailure).toMatchObject({ step: "unknown", text: "Hello", canSend: true });
    expect(keys).toEqual(["key-1", "key-1"]);
    expect(steps.state()).toMatchObject({ step: "sent", text: "" });
  });

  it("Given a message on its way, when the text is typed over, then the words sent stay until the answer", async () => {
    const { steps } = setUp(() => ({ ok: true, value: {} }));
    steps.setText("Hello");

    const sending = steps.send(A);
    steps.setText("Other words");
    const during = steps.state().text;
    await sending;

    expect(during).toBe("Hello");
    expect(steps.state()).toMatchObject({ step: "sent", text: "" });
  });
});
