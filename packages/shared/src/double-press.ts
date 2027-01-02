// A button that does the next step of a job, in the place of the last one (web and phone).
/** As long as a second press can take. */
export const DOUBLE_PRESS_MS = 600;

/** "I'm here" stands where "On my way" stood: the second press of a fast double press was meant for the step before. */
export function doublePress() {
  const changed = { jobId: "", at: 0 };
  return {
    /** Call when a step is done, just before the button says the next one. */
    stepDone: (jobId: string) => void Object.assign(changed, { jobId, at: Date.now() }),
    isSecond: (jobId: string) =>
      changed.jobId === jobId && Date.now() - changed.at < DOUBLE_PRESS_MS,
  };
}
