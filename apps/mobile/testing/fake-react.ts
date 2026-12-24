// Outside `src`: it needs vitest, a dev package that shipped code may not use.
// A stand-in React for the Business settings hook tests (as calendar's use-calendar.test.ts): React
// Native can't render in vitest, so these few lines run the hooks as they are. TanStack Query is the
// real core (cache, keys, invalidate), only its React binding is replaced.
import type * as Query from "@tanstack/react-query";
import { vi } from "vitest";

type Effect = { deps: unknown[] | undefined; stop?: (() => void) | undefined };

let cells: unknown[] = [];
let next = 0;
let pending: (() => void)[] = [];
let isDirty = false;
let client: Query.QueryClient;

const changed = (before: unknown[] | undefined, after: unknown[] | undefined) =>
  !before || !after || after.some((one, i) => !Object.is(one, before[i]));

function cell<T>(first: () => T): [T, number] {
  const at = next++;
  if (!(at in cells)) cells[at] = first();
  return [cells[at] as T, at];
}

function useState(first: unknown) {
  const [value, at] = cell(() => (typeof first === "function" ? first() : first));
  const set = (to: unknown) => {
    const now = typeof to === "function" ? to(cells[at]) : to;
    if (Object.is(now, cells[at])) return;
    cells[at] = now;
    isDirty = true;
  };
  return [value, set] as const;
}
const useRef = (first: unknown) => cell(() => ({ current: first }))[0];
function useMemo<T>(make: () => T, deps: unknown[]): T {
  const [kept] = cell(() => ({ deps: undefined as unknown[] | undefined, value: undefined as T }));
  if (changed(kept.deps, deps)) Object.assign(kept, { deps, value: make() });
  return kept.value;
}
const useCallback = <T>(run: T, deps: unknown[]): T => useMemo(() => run, deps);
function useEffect(run: () => unknown, deps?: unknown[]) {
  const [kept] = cell<Effect & { hasRun: boolean }>(() => ({ deps: undefined, hasRun: false }));
  if (kept.hasRun && !changed(kept.deps, deps)) return;
  Object.assign(kept, { deps, hasRun: true });
  pending.push(() => {
    kept.stop?.();
    const stop = run();
    kept.stop = typeof stop === "function" ? (stop as () => void) : undefined;
  });
}
function useReducer(reduce: (state: unknown, action: unknown) => unknown, first: unknown) {
  const [state, set] = useState(first);
  return [state, (action: unknown) => set((now: unknown) => reduce(now, action))];
}
const useId = () => cell(() => `id-${next}`)[0];
function useSyncExternalStore(subscribe: (l: () => void) => () => void, read: () => unknown) {
  useEffect(
    () =>
      subscribe(() => {
        isDirty = true;
      }),
    [subscribe],
  );
  return read();
}

const hooks = {
  useState,
  useRef,
  useMemo,
  useCallback,
  useEffect,
  useLayoutEffect: useEffect,
  useReducer,
  useId,
  useSyncExternalStore,
};
export const react = { ...hooks, default: hooks };

export function reactQuery(real: typeof Query) {
  const notify = () => {
    isDirty = true;
  };
  return {
    ...real,
    useQueryClient: () => client,
    useQuery: (options: Query.QueryObserverOptions) => {
      const [observer] = cell(() => new real.QueryObserver(client, options));
      observer.setOptions(options);
      useEffect(() => observer.subscribe(notify), [observer]);
      return observer.getOptimisticResult(client.defaultQueryOptions(options));
    },
    useMutation: (options: Query.MutationObserverOptions) => {
      const [observer] = cell(() => new real.MutationObserver(client, options));
      observer.setOptions(options);
      useEffect(() => observer.subscribe(notify), [observer]);
      const mutate = (value: unknown) => observer.mutate(value as never);
      return {
        ...observer.getCurrentResult(),
        mutate: (value: unknown) => void mutate(value).catch(() => undefined),
        mutateAsync: mutate,
      };
    },
  };
}

export const router = {
  back: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  navigate: vi.fn(),
  dismiss: vi.fn(),
  canGoBack: () => true,
};
export const expoRouter = {
  router,
  useRouter: () => router,
  useIsFocused: () => true,
  useFocusEffect: (run: () => unknown) => useEffect(run, [run]),
};

/**
 * One screen: `use` is called again after every change, `current` is what the last render gave.
 * Call `settle()` after anything that may change it.
 */
export async function mount<T>(use: () => T) {
  const { QueryClient } = await vi.importActual<typeof Query>("@tanstack/react-query");
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  cells = [];
  pending = [];
  const screen = {
    current: undefined as T,
    client,
    render() {
      next = 0;
      isDirty = false;
      screen.current = use();
      for (const run of pending.splice(0)) run();
    },
    /** The person went back: every effect is cleaned up. */
    unmount() {
      for (const kept of cells) (kept as Partial<Effect> | null | undefined)?.stop?.();
    },
    async settle(ms = 0) {
      // React draws a change at once, so its effects' timers start before time passes.
      if (isDirty) screen.render();
      if (ms > 0) await vi.advanceTimersByTimeAsync(ms);
      for (let i = 0; i < 25; i++) {
        if (isDirty) screen.render();
        await vi.advanceTimersByTimeAsync(1);
      }
    },
  };
  screen.render();
  await screen.settle();
  return screen;
}
