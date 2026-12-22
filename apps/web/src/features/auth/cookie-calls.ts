// The calls that change the remembered session's cookie (B390). The page can drop a late answer,
// but the browser still takes its Set-Cookie, so a new log in waits for the older calls first.

/** The longest a log in waits for older calls. After it the log in stays in the tab only. */
export const COOKIE_WAIT_MS = 3 * 1000;

export function createCookieCalls() {
  const out = new Set<Promise<unknown>>();
  return {
    /** Counts a call as on its way until it answers or fails. */
    track<T>(call: Promise<T>): Promise<T> {
      out.add(call);
      const done = () => void out.delete(call);
      call.then(done, done);
      return call;
    },
    /** True once every call on its way now has landed, at once with none; false at the limit. */
    async landed(): Promise<boolean> {
      if (out.size === 0) return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), COOKIE_WAIT_MS);
      });
      const all = Promise.allSettled([...out]).then(() => true);
      const inTime = await Promise.race([all, limit]);
      clearTimeout(timer);
      return inTime;
    },
  };
}
