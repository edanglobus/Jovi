// Aborts every request the perf run must not send: the API (/v1/**) and any other origin.
// The run loads only /login from the local server, so no real call, token or business data.

/**
 * @param {string} origin the local server, like http://127.0.0.1:4173
 * @returns {{ handle(route: any): Promise<void>, readonly blockedCount: number }}
 */
export function createRequestGuard(origin) {
  let blockedCount = 0;
  return {
    async handle(route) {
      const url = new URL(route.request().url());
      if (url.origin === origin && !url.pathname.startsWith("/v1/") && url.pathname !== "/v1") {
        await route.continue();
        return;
      }
      blockedCount += 1;
      await route.abort();
    },
    get blockedCount() {
      return blockedCount;
    },
  };
}
