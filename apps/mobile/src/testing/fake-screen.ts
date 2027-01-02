// A stand-in for React, React Native, @jovi/ui and TanStack Query, so a screen and the real hooks under
// it run in node (React Native can't render here). `mount` draws the screen into plain nodes; tests read
// its words and press what a person would press. A test file mocks each package with the export here:
//   vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
// and so for reactQuery, ui, reactNative and safeArea. Only test files may import vitest, so none is here.

type Run = () => unknown;
interface Cell {
  value?: unknown;
  deps?: readonly unknown[] | undefined;
  cleanup?: unknown;
}
interface Element {
  $$typeof: symbol;
  type: unknown;
  key: string | null;
  props: Record<string, unknown>;
}
export interface Node {
  type: string;
  props: Record<string, unknown>;
  children: (Node | string)[];
}

interface Stand {
  instances: Map<string, Cell[]>;
  cells: Cell[];
  next: number;
  effects: { cell: Cell; run: () => unknown }[];
  queries: Map<string, { data?: unknown; error: unknown; fetching: boolean }>;
  mounts: number;
}
// On globalThis: after `vi.resetModules()` the mocked packages and `mount` still share it.
const holder = globalThis as unknown as { fakeScreen?: Stand };
holder.fakeScreen ??= {
  instances: new Map(),
  cells: [],
  next: 0,
  effects: [],
  queries: new Map(),
  mounts: 0,
};
const stand = holder.fakeScreen;

const cell = (): Cell => {
  const at = stand.next++;
  stand.cells[at] ??= {};
  return stand.cells[at] as Cell;
};
const changed = (before: readonly unknown[] | undefined, deps: readonly unknown[] | undefined) =>
  !before || !deps || deps.some((one, i) => !Object.is(one, before[i]));
const useState = (first: unknown) => {
  const at = cell();
  if (!("value" in at)) at.value = typeof first === "function" ? (first as Run)() : first;
  const set = (to: unknown) => {
    at.value = typeof to === "function" ? (to as (old: unknown) => unknown)(at.value) : to;
  };
  return [at.value, set];
};
const useMemo = (make: Run, deps: readonly unknown[]) => {
  const at = cell();
  if (changed(at.deps, deps)) Object.assign(at, { deps, value: make() });
  return at.value;
};
const useEffect = (run: Run, deps?: readonly unknown[]) => {
  const at = cell();
  if (!changed(at.deps, deps)) return;
  at.deps = deps;
  stand.effects.push({ cell: at, run });
};
export const react = {
  useState,
  useMemo,
  useEffect,
  useLayoutEffect: useEffect,
  useCallback: (run: unknown, deps: readonly unknown[]) => useMemo(() => run, deps),
  useRef: (first: unknown) => useState({ current: first })[0],
  useId: () => useState(`id${stand.next}`)[0],
  useSyncExternalStore: (_listen: unknown, read: Run) => read(),
  memo: (component: unknown) => component,
};

interface Options {
  queryKey: unknown[];
  queryFn?: unknown;
  enabled?: boolean;
}
const start = async ({ queryKey, queryFn }: Options) => {
  const key = JSON.stringify(queryKey);
  const entry = stand.queries.get(key) ?? { error: null, fetching: false };
  stand.queries.set(key, entry);
  entry.fetching = true;
  try {
    entry.data = await (queryFn as () => Promise<unknown>)();
    entry.error = null;
  } catch (error) {
    entry.error = error;
  }
  entry.fetching = false;
};
const useQuery = (options: Options) => {
  const key = JSON.stringify(options.queryKey);
  const can = options.enabled !== false && typeof options.queryFn === "function";
  if (can && !stand.queries.has(key)) void start(options);
  const entry = stand.queries.get(key);
  const isPending = entry?.data === undefined && !entry?.error;
  return {
    data: entry?.data,
    error: entry?.error ?? null,
    isPending,
    isLoading: isPending && can,
    isError: Boolean(entry?.error),
    isSuccess: entry?.data !== undefined,
    isFetching: entry?.fetching ?? false,
    dataUpdatedAt: Date.now(),
    errorUpdatedAt: 0,
    refetch: () => start(options),
  };
};
const useMutation = (options: {
  mutationFn: (value: unknown) => Promise<unknown>;
  onSuccess?: (result: unknown) => void;
  onError?: (error: unknown) => void;
}) => {
  const at = stand.next++;
  stand.cells[at] ??= { value: { isPending: false } };
  const state = (stand.cells[at] as Cell).value as { isPending: boolean };
  const mutate = (value?: unknown) => {
    state.isPending = true;
    void options
      .mutationFn(value)
      .then(options.onSuccess, options.onError)
      .finally(() => {
        state.isPending = false;
      });
  };
  return { mutate, isPending: state.isPending };
};
const under = (key: readonly unknown[] = []) =>
  [...stand.queries.keys()].filter((one) => one.startsWith(JSON.stringify(key).slice(0, -1)));
const client = {
  invalidateQueries: async ({ queryKey }: { queryKey?: unknown[] } = {}) => {
    for (const key of under(queryKey)) stand.queries.delete(key);
  },
  removeQueries: ({ queryKey }: { queryKey?: unknown[] } = {}) => {
    for (const key of under(queryKey)) stand.queries.delete(key);
  },
  getQueryData: (key: unknown[]) => stand.queries.get(JSON.stringify(key))?.data,
  setQueryData: (key: unknown[], data: unknown) => {
    stand.queries.set(JSON.stringify(key), { data, error: null, fetching: false });
  },
};
export const reactQuery = {
  useQuery,
  useMutation,
  useQueries: ({
    queries,
    combine,
  }: {
    queries: Options[];
    combine?: (all: unknown) => unknown;
  }) => {
    const all = queries.map(useQuery);
    return combine ? combine(all) : all;
  },
  useQueryClient: () => client,
  queryOptions: (options: unknown) => options,
  keepPreviousData: (data: unknown) => data,
  skipToken: Symbol("skipToken"),
};

export const ui = (() => {
  const names = [
    "Avatar",
    "Button",
    "Checkbox",
    "ChoiceChips",
    "ChoicePair",
    "DetailPage",
    "DropList",
    "FieldBox",
    "FieldGroup",
    "FieldRow",
    "ValueRow",
    "SideField",
    "SideRow",
    "SwitchRow",
    "CountField",
    "MonthPick",
    "TurnWheel",
    "TeamRow",
    "TeamHours",
    "Dialog",
    "FormNote",
    "GroupCard",
    "HeadCard",
    "Icon",
    "Input",
    "InputRow",
    "PhoneInput",
    "LegacyButton",
    "ListRow",
    "MoreRow",
    "Notice",
    "Segmented",
    "SheetPage",
    "Spinner",
    "StateCard",
    "RowButton",
    "TextLink",
  ];
  const tokens = new Proxy(
    {},
    { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => 0 }) }) },
  );
  return {
    ...Object.fromEntries(names.map((name) => [name, name])),
    NewGroups: "NewGroups",
    haptic: () => undefined,
    themed: (make: (colors: unknown) => unknown) => () => make(tokens),
    useColors: () => tokens,
    useLook: () => "light",
    radius: tokens,
    space: tokens,
    textStyles: tokens,
    fonts: tokens,
    tokens,
  };
})();

const backs: (() => boolean)[] = [];
/** Android's back: the last one that listens gets it. */
export const pressBack = () => backs.at(-1)?.();
export const forgetBacks = () => void backs.splice(0);
/** How many listen to it. */
export const backListeners = () => backs.length;

export const reactNative = {
  View: "View",
  Text: "Text",
  ScrollView: "ScrollView",
  Pressable: "Pressable",
  ActivityIndicator: "ActivityIndicator",
  Modal: "Modal",
  Switch: "Switch",
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Platform: {
    OS: "ios",
    select: (all: { ios?: unknown; default?: unknown }) => all.ios ?? all.default,
  },
  Keyboard: { dismiss: () => undefined },
  BackHandler: {
    addEventListener: (_event: string, onBack: () => boolean) => {
      backs.push(onBack);
      return { remove: () => void backs.splice(backs.indexOf(onBack), 1) };
    },
  },
  Linking: { openURL: async () => undefined, openSettings: async () => undefined },
  AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) },
};

export const safeArea = {
  SafeAreaView: "View",
  useSafeAreaInsets: () =>
    Object.fromEntries(["top", "bottom", "left", "right"].map((side) => [side, 0])),
};

/** Forgets every drawn screen and every read answer: call before each test. */
export function resetScreens() {
  stand.instances.clear();
  stand.queries.clear();
  stand.effects = [];
}

const isElement = (value: unknown): value is Element =>
  typeof value === "object" && value !== null && "$$typeof" in value;
const holdsElements = (value: unknown): boolean =>
  isElement(value) || (Array.isArray(value) && value.some(holdsElements));

/** What a host element draws from: a closed MoreRow draws no children, a hidden Dialog nothing. */
function shownProps({ type, props }: Element): Record<string, unknown> | null {
  if (type === "Dialog" && !props.visible) return null;
  if (type === "BottomSheet" && props.isOpen === false) return null;
  return type === "MoreRow" && !props.open ? { ...props, children: null } : props;
}

/** Elements in other props first (title, end, hint), then the children, then the footer. */
function partsOf(shown: Record<string, unknown>): unknown[] {
  const inside = Object.entries(shown)
    .filter(([name, value]) => name !== "children" && name !== "footer" && holdsElements(value))
    .map(([, value]) => value);
  return [...inside, shown.children, shown.footer];
}

const FIELDS = [
  "FieldBox",
  "FieldRow",
  "SideField",
  "CountField",
  "Input",
  "InputRow",
  "PhoneInput",
];
const TEXT_PROPS = ["subtitle", "line", "titleEnd", "body", "hint", "error", "placeholder"];

interface Named {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}
/** A sheet's X, and "Add" at the end of an empty row: words of their own, as a screen reader hears them. */
const spokenParts = ({
  closeLabel,
  onClose,
  add,
  value,
  label,
  onPress,
}: Record<string, unknown>) => [
  closeLabel && { label: closeLabel, onPress: onClose },
  add && !value && { label: `${add}: ${label}`, onPress },
];
const namedParts = (props: Record<string, unknown>) =>
  [
    ...spokenParts(props),
    props.action,
    props.sideAction,
    props.close,
    props.button,
    props.less,
    props.before,
    props.after,
    props.main,
    props.second,
    props.last,
    props.more,
  ].filter(Boolean) as Named[];
const choicesOf = (props: Record<string, unknown>) =>
  (props.choices ?? props.options ?? []) as { value: string; label: string }[];

/** What only these show: a person's day, a value picked in a sheet. */
const SAID: Record<string, readonly string[]> = {
  TeamRow: ["name", "word"],
  ValueRow: ["value"],
  FieldRow: ["usual"],
};

/** The words one node itself shows. */
function ownWords({ type, props }: Node): string[] {
  const isOpenMore = type === "MoreRow" && Boolean(props.open);
  const heading = isOpenMore ? [props.title, props.hideLabel] : [props.label];
  if (type !== "MoreRow") heading.push(props.title);
  return [
    ...heading,
    ...[...(SAID[type] ?? []), ...TEXT_PROPS].map((name) => props[name]),
    ...[...choicesOf(props), ...namedParts(props)].map((one) => one.label),
  ].filter((one): one is string => typeof one === "string" && one !== "");
}

const wordsOf = (node: Node | string): string[] =>
  typeof node === "string" ? [node] : [...ownWords(node), ...node.children.flatMap(wordsOf)];

interface Press {
  run: () => void;
  off: boolean;
}

/** How this node is pressed by `label`; null: it is not. */
function pressOf(node: Node, label: string): Press | null {
  const { type, props } = node;
  const choice = choicesOf(props).find((one) => one.label === label);
  if (choice) {
    const pick = (props.onValueChange ?? props.onPick) as (value: string | null) => void;
    // The picked chip, pressed again, is off.
    const isUndo = type === "ChoiceChips" && props.picked === choice.value;
    return { run: () => pick(isUndo ? null : choice.value), off: false };
  }
  const named = namedParts(props).find((one) => one.label === label && one.onPress);
  if (named) return { run: named.onPress, off: Boolean(named.disabled) };
  const more = props.more as { label: string; onMore?: () => void } | undefined;
  if (more?.onMore && more.label === label) return { run: more.onMore, off: false };
  if (type === "MoreRow" && !props.open && props.label === label) {
    const open = props.onOpenChange as (open: boolean) => void;
    return { run: () => open(true), off: false };
  }
  if (typeof props.onPress !== "function" || !wordsOf(node).includes(label)) return null;
  return { run: props.onPress as () => void, off: Boolean(props.disabled || props.loading) };
}

/** `wait` moves the fake clock by nothing, so answers on their way land. */
export function mount(screen: () => unknown, wait: () => Promise<unknown>) {
  const root = `m${++stand.mounts}`;
  let drawn = new Set<string>();

  const expand = (node: unknown, path: string): (Node | string)[] => {
    if (node === null || node === undefined || typeof node === "boolean") return [];
    if (typeof node === "string" || typeof node === "number") return [String(node)];
    if (Array.isArray(node)) {
      return node.flatMap((one, i) => expand(one, `${path}.${(isElement(one) && one.key) || i}`));
    }
    const element = node as Element;
    const { type, props, key } = element;
    if (typeof type === "function") {
      return draw(() => type(props), `${path}/${type.name}:${key ?? ""}`);
    }
    if (typeof type !== "string") return expand(props.children, `${path}.f`);
    const shown = shownProps(element);
    if (!shown) return [];
    const children = partsOf(shown).flatMap((one, i) => expand(one, `${path}.${type}${i}`));
    return [{ type, props: shown, children }];
  };

  const draw = (component: () => unknown, path: string): (Node | string)[] => {
    drawn.add(path);
    const cells = stand.instances.get(path) ?? [];
    stand.instances.set(path, cells);
    const before = { cells: stand.cells, next: stand.next };
    Object.assign(stand, { cells, next: 0 });
    const out = component();
    Object.assign(stand, before);
    return expand(out, path);
  };

  const cleanUp = (cell: Cell | undefined) => {
    if (typeof cell?.cleanup === "function") cell.cleanup();
  };
  /** Takes away this screen's components that were not drawn. */
  const drop = (keep: Set<string>) => {
    for (const [path, cells] of stand.instances) {
      if (!`${path}/`.startsWith(`${root}/`) || keep.has(path)) continue;
      cells.forEach(cleanUp);
      stand.instances.delete(path);
    }
  };

  let tree: (Node | string)[] = [];
  const render = () => {
    drawn = new Set();
    tree = draw(screen, root);
    drop(drawn);
    for (const { cell, run } of stand.effects.splice(0)) {
      cleanUp(cell);
      cell.cleanup = run();
    }
  };

  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      await wait();
      render();
    }
  };

  const nodes = (from: (Node | string)[] = tree): Node[] =>
    from.flatMap((node) => (typeof node === "string" ? [] : [node, ...nodes(node.children)]));
  const words = () => tree.flatMap(wordsOf);

  /** The deepest thing to press that says `label`. */
  const pressable = (label: string): Press | null => {
    for (const node of nodes().reverse()) {
      const found = pressOf(node, label);
      if (found) return found;
    }
    return null;
  };
  const input = (label: string) =>
    nodes().find((node) => FIELDS.includes(node.type as string) && node.props.label === label);

  /** Presses without waiting, as a second finger would. A button that is off does nothing. */
  const tap = (label: string) => {
    const found = pressable(label);
    if (!found) throw new Error(`nothing to press says "${label}" in:\n${words().join("\n")}`);
    if (!found.off) found.run();
  };

  return {
    settle,
    words,
    nodes: () => nodes(),
    /** Every word on screen as one text. */
    text: () => words().join("\n"),
    tap,
    async press(label: string) {
      tap(label);
      await settle();
    },
    isOff: (label: string) => pressable(label)?.off,
    async type(label: string, value: string) {
      const field = input(label);
      if (!field) throw new Error(`no field "${label}" in:\n${words().join("\n")}`);
      (field.props.onChangeText as (text: string) => void)(value);
      await settle();
    },
    value: (label: string) => input(label)?.props.value,
    async unmount() {
      drop(new Set());
      await wait();
    },
  };
}

export type Screen = ReturnType<typeof mount>;
