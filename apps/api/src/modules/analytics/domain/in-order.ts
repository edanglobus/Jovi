// How the rows of an Insights card are ordered (B458).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api

type Order<T> = (a: T, b: T) => number;

/** Rows in the order of the first rule that tells two apart. */
export const inOrder = <T>(rows: readonly T[], ...rules: Order<T>[]): T[] =>
  rows.toSorted((a, b) => {
    for (const rule of rules) {
      const order = rule(a, b);
      if (order !== 0) return order;
    }
    return 0;
  });
export const mostFirst =
  <T>(value: (row: T) => number): Order<T> =>
  (a, b) =>
    value(b) - value(a);
/** A to Z, null last. */
export const byText =
  <T>(value: (row: T) => string | null): Order<T> =>
  (a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === y) return 0;
    if (x === null || y === null) return x === null ? 1 : -1;
    return x < y ? -1 : 1;
  };
export const nullLast =
  <T>(value: (row: T) => unknown): Order<T> =>
  (a, b) =>
    Number(value(a) === null) - Number(value(b) === null);
export const listed =
  <T, V>(list: readonly V[], value: (row: T) => V): Order<T> =>
  (a, b) =>
    list.indexOf(value(a)) - list.indexOf(value(b));
/** Closed jobs, the last one first. */
export const lastClosedFirst = <T extends { closedAt: string; jobId: string }>(
  jobs: readonly T[],
) =>
  inOrder(
    jobs,
    mostFirst((job) => Date.parse(job.closedAt)),
    byText((job) => job.jobId),
  );
