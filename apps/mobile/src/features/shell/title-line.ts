/** The line under a page's title. Empty while it loads, so the page doesn't move down when it comes. */
export const titleLine = (line: string | undefined, isLoading: boolean): string | undefined =>
  line ?? (isLoading ? " " : undefined);
