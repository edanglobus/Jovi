import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import { TestRunner } from "vitest";

// Vitest gives up on a test that runs out of time, but its code runs on. Two tests inside React's
// `act` at once break every test after them. So a test out of time starts no new `act`, and the
// one still running ends before `afterEach` (B446).

type Act = (work: () => unknown) => PromiseLike<unknown>;
/** One run of a test's own code. `afterEach` and the other hooks are not part of it. */
interface Body {
  over: boolean;
  acts: Promise<unknown>;
}

/** An `act` that never ends must not hang the run. */
const LONGEST_WAIT_MS = 10_000;
// A test's fake timers may still be on.
const { setTimeout, clearTimeout } = globalThis;

const React = createRequire(import.meta.url)("react") as { act: Act };
const realAct = React.act;
const bodies = new AsyncLocalStorage<Body>();

React.act = (work) => {
  const body = bodies.getStore();
  if (!body) return realAct(work);
  if (body.over) throw new Error("This test ran out of time: it can't start a new `act`");
  const result = realAct(work);
  // React allows one `then` per `act`, so wait for it inside the test's own.
  const then = (ok?: (value: unknown) => unknown, bad?: (reason: unknown) => unknown) => {
    let ended: () => void = () => undefined;
    const end = new Promise<void>((resolve) => {
      ended = resolve;
    });
    body.acts = Promise.all([body.acts, end]);
    return result.then(
      (value) => {
        ended();
        return ok?.(value);
      },
      (reason) => {
        ended();
        return bad?.(reason);
      },
    );
  };
  return { then } as PromiseLike<unknown>;
};

// biome-ignore lint/style/noDefaultExport: vitest takes the runner as the default export
export default class SteadyRunner extends TestRunner {
  async runTask(test: Parameters<typeof TestRunner.getTestFn>[0]) {
    const body: Body = { over: false, acts: Promise.resolve() };
    try {
      await bodies.run(body, TestRunner.getTestFn(test));
    } finally {
      body.over = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const longest = new Promise((done) => {
        timer = setTimeout(done, LONGEST_WAIT_MS);
      });
      await Promise.race([body.acts, longest]);
      clearTimeout(timer);
    }
  }
}
