// The page behind a section route (B484). A section loads its page on its own, so a test loads it
// first; a route that holds its page at once gives it as it is. Only test files import this.

interface PageRoute {
  options: { component?: unknown };
}
type LazyPage = ((props: object) => { type: unknown }) & { preload?: () => Promise<unknown> };

const lazyPageOf = (route: PageRoute | undefined) =>
  route?.options.component as LazyPage | undefined;

/** Whether the route's page is a file of its own that is asked for when needed. */
export const isLazy = (route: PageRoute | undefined) =>
  typeof lazyPageOf(route)?.preload === "function";

/** The page component a route shows, loaded first when it is lazy. */
export async function pageOf(route: PageRoute | undefined): Promise<unknown> {
  const page = lazyPageOf(route);
  if (!page || !isLazy(route)) return page;
  await page.preload?.();
  return page({}).type;
}
