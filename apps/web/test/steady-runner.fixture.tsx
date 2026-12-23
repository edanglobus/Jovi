// Not a test of the app: steady-runner.test.ts runs it and reads which tests fail.
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

/** Keeps the thread busy, as a big page does. The real clock: the timers are fake. */
const now = process.hrtime.bigint.bind(process.hrtime);
function work(ms: number) {
  const end = now() + BigInt(ms) * 1_000_000n;
  while (now() < end);
}

function Page() {
  const [text, setText] = useState("loading");
  useEffect(() => setText("ready"), []);
  return <p>{text}</p>;
}

async function open(stepMs = 0) {
  await act(async () => root.render(<Page />));
  for (let i = 0; i < 9; i += 1) {
    await act(async () => {
      work(stepMs);
      await vi.advanceTimersByTimeAsync(5);
    });
  }
}

it("slow", async () => {
  for (let i = 0; i < 3; i += 1) await open(30);
}, 200);

it.each([1, 2, 3, 4])("next %i", async () => {
  await open();
  expect(host.textContent).toBe("ready");
});

// Last: React has no way out of an `act` that never ends.
it("stuck", async () => {
  await act(() => new Promise<void>(() => undefined));
}, 200);
