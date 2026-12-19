// One timer loop for background work (outbox, queue). Spec: agent-os/specs/2026-12-15-1030-job-queue

/**
 * Runs `run` every `intervalMs`, never two at once: a tick while a run is going is skipped.
 * `run` must not throw. Answers the function that stops the timer.
 */
export function startTimer(run: () => Promise<void>, intervalMs: number): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void run().finally(() => {
      running = false;
    });
  }, intervalMs);
  // Do not keep the process alive for a timer alone.
  timer.unref();
  return () => clearInterval(timer);
}
