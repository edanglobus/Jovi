import { setImmediate } from "node:timers/promises";

/**
 * A sleep for `createApp({ sleep })` that takes no real time. It ends one turn later, not at once,
 * so a fake vendor that already answered counts as done before the wait is over (B468).
 */
export const noWait = async (_ms: number): Promise<void> => {
  await setImmediate();
};

/** Lets everything that can run now run, without real time. What still waits then is stuck. */
export async function letItRun(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) await setImmediate();
}
