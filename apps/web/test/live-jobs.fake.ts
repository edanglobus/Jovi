// Test helper for the LiveJobs port (B122): job changes of a business in memory. Never shipped.
// - watches: every watch started, with its business and whether it was stopped
// - setStatus: the watch goes connecting, live or down (each open watch hears it)
// - change: a job of the business changed (an optional row payload, which must be ignored)
import type { LiveJobs, LiveStatus } from "../src/features/auth";

interface FakeWatch {
  businessId: string;
  stopped: boolean;
  onChange: (...args: unknown[]) => void;
  onStatus: (status: LiveStatus) => void;
}

export function createFakeLiveJobs(initial: LiveStatus = "connecting") {
  let status: LiveStatus = initial;
  const watches: FakeWatch[] = [];
  const open = () => watches.filter((watch) => !watch.stopped);
  const liveJobs: LiveJobs = {
    watch(businessId, listeners) {
      const watch: FakeWatch = {
        businessId,
        stopped: false,
        onChange: listeners.onChange as (...args: unknown[]) => void,
        onStatus: listeners.onStatus,
      };
      watches.push(watch);
      watch.onStatus(status);
      return () => {
        watch.stopped = true;
      };
    },
  };
  return {
    liveJobs,
    watches,
    open,
    setStatus(next: LiveStatus) {
      status = next;
      for (const watch of open()) watch.onStatus(next);
    },
    change(payload?: unknown) {
      for (const watch of open()) {
        if (payload === undefined) watch.onChange();
        else watch.onChange(payload);
      }
    },
  };
}
