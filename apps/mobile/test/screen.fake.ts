// Test support (B507). React Native can't render in vitest, so a small stand-in runs the real routes,
// screens and hooks: React's hooks and the native parts are stand-ins, TanStack Query is the real one.
// Elements come from the real JSX runtime; a page is read as its words and pressed by them.
import { colors, radius, space, textStyles, tokens, typography } from "@jovi/shared";
import { vi } from "vitest";

type Props = Record<string, unknown>;
export type Node = string | { type: string; props: Props; kids: Node[] };
type Cell = { value?: unknown; deps?: unknown[] | undefined; cleanup?: unknown };
type Instance = { cells: Cell[]; next: number };
type Root = {
  element: () => unknown;
  instances: Map<string, Instance>;
  nodes: Node[];
};

const PERSON = "0193b6a0-7c00-7000-8000-0000000000a9";

/** What the app around the screen says: a test sets it, the stand-ins read it. */
export const seen = {
  focused: true,
  /** For a test whose fake appearance asks it. */
  isNewLook: false,
  signedIn: true,
  userId: PERSON,
  /** The token left some businesses out. */
  truncated: false,
  /** The last call found no network. */
  offline: false,
  /** The route names under the page, first to last, as `usePageBack` reads them (B820). */
  under: [] as string[],
  /** False: the page was opened with nothing behind it. */
  behind: true,
  params: {} as Record<string, string>,
  businesses: {} as Record<string, string[]>,
  appListeners: new Set<(state: string) => void>(),
  appState: "active",
  api: (_id: string, _input: unknown): unknown => undefined,
  openUrl: vi.fn(async (_url: string) => undefined),
  openSettings: vi.fn(async () => undefined),
  /** The iPhone's action sheet: a test reads its `options` and answers with an index. */
  actionSheet: vi.fn((_ask: { options: string[] }, _pick: (index: number) => void) => undefined),
  share: vi.fn(async (_uri: string) => undefined),
  signOut: vi.fn(async () => undefined),
  router: {
    push: vi.fn(),
    navigate: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    dismiss: vi.fn(),
    dismissTo: vi.fn(),
    canGoBack: (): boolean => seen.behind,
    setParams: (next: Record<string, unknown>) => void Object.assign(seen.params, next),
  },
  /** What `usePreventRemove` last said: while `on`, going back asks the page instead (B485). */
  guard: { on: false, ask: (_: { data: { action: unknown } }): void => undefined },
  /** What a page sends to the navigator itself, e.g. the way back it held up. */
  dispatch: vi.fn((_action: unknown) => undefined),
  storage: { get: vi.fn(), set: vi.fn(), delete: vi.fn(), remove: vi.fn() },
  /** The look the page is in now. */
  look: "light" as "light" | "dark",
  /** The look and background the app was turned to (B675). */
  showLook: vi.fn(),
  /** The token is asked again: a test puts the new `businesses` in it. */
  refresh: vi.fn((): unknown => undefined),
  /** The phone's secure storage, for features that keep things on it. */
  kept: new Map<string, string>(),
  client: undefined as unknown,
};

export const good = (value: unknown) => ({ ok: true, value });
/** No `status`: no answer came. */
export const bad = (code: string, status?: number) => ({
  ok: false,
  ...(status !== undefined && { status }),
  error: { code, message: "" },
});
/** An answer that never comes. */
export const never = () => new Promise<never>(() => undefined);
/** An answer that comes when the test says so. */
export function held() {
  let answer: (value: unknown) => void = () => undefined;
  const wait = new Promise((resolve) => {
    answer = resolve;
  });
  return { route: () => wait, answer: (value: unknown) => answer(value) };
}

type Asked = {
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, unknown>;
};

/** A fake API from one answer per route id; a test puts its own answer in `routes`. */
export function fakeRoutes(routes: Record<string, (input: Asked) => unknown>) {
  const calls: { id: string; input: Asked }[] = [];
  seen.api = (id, input) => {
    calls.push({ id, input: input as Asked });
    const route = routes[id];
    if (!route) throw new Error(`the fake has no route ${id}`);
    return route(input as Asked);
  };
  return {
    routes,
    asked: (id: string) => calls.filter((call) => call.id === id).map((call) => call.input),
  };
}

const sessionListeners = new Set<() => void>();
const sessionStore = {
  state: () =>
    seen.signedIn
      ? { status: "signed_in", session: { accessToken: "token", userId: seen.userId } }
      : { status: "signed_out" },
  subscribe: (listener: () => void) => {
    sessionListeners.add(listener);
    return () => sessionListeners.delete(listener);
  },
};

/** Someone signs in on this phone; null: the person signs out. */
export function signInAs(userId: string | null) {
  seen.signedIn = userId !== null;
  if (userId !== null) seen.userId = userId;
  for (const listener of sessionListeners) listener();
}

let current: Instance | undefined;
let effects: (() => void)[] = [];
let roots: Root[] = [];

function cell(): { at: Cell; fresh: boolean } {
  const instance = current as Instance;
  const index = instance.next++;
  const fresh = !instance.cells[index];
  if (fresh) instance.cells[index] = {};
  return { at: instance.cells[index] as Cell, fresh };
}

const changed = (last: unknown[] | undefined, deps: unknown[] | undefined) =>
  !last || !deps || deps.length !== last.length || deps.some((one, i) => !Object.is(one, last[i]));

function useState(first: unknown) {
  const { at, fresh } = cell();
  if (fresh) at.value = typeof first === "function" ? (first as () => unknown)() : first;
  const set = (to: unknown) => {
    at.value = typeof to === "function" ? (to as (old: unknown) => unknown)(at.value) : to;
  };
  return [at.value, set] as const;
}

const useRef = (first?: unknown) => useState({ current: first })[0];

function useMemo(make: () => unknown, deps?: unknown[]) {
  const { at, fresh } = cell();
  if (fresh || changed(at.deps, deps)) {
    at.value = make();
    at.deps = deps;
  }
  return at.value;
}

function useEffect(run: () => unknown, deps?: unknown[]) {
  const { at, fresh } = cell();
  if (!fresh && !changed(at.deps, deps)) return;
  at.deps = deps;
  effects.push(() => {
    if (typeof at.cleanup === "function") at.cleanup();
    at.cleanup = run();
  });
}

export async function react() {
  const actual = await vi.importActual<Record<string, unknown>>("react");
  const stand = {
    ...actual,
    useState,
    useRef,
    useMemo,
    useCallback: (run: unknown, deps: unknown[]) => useMemo(() => run, deps),
    useEffect,
    useLayoutEffect: useEffect,
    useReducer: (reduce: (s: unknown, a: unknown) => unknown, first: unknown) => {
      const [state, set] = useState(first);
      return [state, (action: unknown) => set((old: unknown) => reduce(old, action))];
    },
    useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
    // What the context was made with: the stand-in has no providers.
    useContext: (context: { _currentValue: unknown }) => context._currentValue,
    useId: () => useState(`id-${Math.random()}`)[0],
    memo: (component: unknown) => component,
  };
  return { ...stand, default: stand };
}

// --- TanStack Query: the real observers, held in a stand-in cell. ---

type Observer = {
  setOptions(options: unknown): void;
  subscribe(listener: () => void): () => void;
  getOptimisticResult(options: unknown): unknown;
  getCurrentResult(): unknown;
  mutate(input: unknown, options?: unknown): Promise<unknown>;
  reset(): void;
};
type Query = typeof import("@tanstack/react-query");

const client = () => seen.client as InstanceType<Query["QueryClient"]>;

function useObserver(make: () => unknown) {
  const [observer] = useState(make) as unknown as [Observer];
  useEffect(() => observer.subscribe(() => undefined), [observer]);
  return observer;
}

function useBase(Kind: unknown, options: unknown) {
  const defaulted = client().defaultQueryOptions(options as never);
  const Made = Kind as new (c: unknown, o: unknown) => Observer;
  const observer = useObserver(() => new Made(client(), defaulted));
  observer.setOptions(defaulted);
  // As the real hook: a read that starts now says so in the first render.
  return observer.getOptimisticResult({ ...defaulted, _optimisticResults: "optimistic" });
}

export async function reactQuery() {
  const actual = await vi.importActual<Query>("@tanstack/react-query");
  return {
    ...actual,
    useQueryClient: () => client(),
    useQuery: (options: unknown) => useBase(actual.QueryObserver, options),
    useInfiniteQuery: (options: unknown) => useBase(actual.InfiniteQueryObserver, options),
    useQueries: ({
      queries,
      combine,
    }: {
      queries: unknown[];
      combine?: (r: unknown) => unknown;
    }) => {
      const all = queries.map((one) => client().defaultQueryOptions(one as never));
      const observer = useObserver(
        () => new actual.QueriesObserver(client(), all as never),
      ) as unknown as InstanceType<Query["QueriesObserver"]>;
      observer.setQueries(all as never);
      const results = observer.getOptimisticResult(all as never, undefined)[0];
      return combine ? combine(results) : results;
    },
    useMutation: (options: unknown) => {
      const observer = useObserver(() => new actual.MutationObserver(client(), options as never));
      observer.setOptions(options);
      const mutateAsync = (input: unknown, more?: unknown) => observer.mutate(input, more);
      return {
        ...(observer.getCurrentResult() as object),
        mutateAsync,
        mutate: (input: unknown, more?: unknown) =>
          void mutateAsync(input, more).catch(() => undefined),
        reset: () => observer.reset(),
      };
    },
  };
}

// --- The native parts, the router and the doors around the feature. ---

export const reactNative = () => ({
  View: "View",
  Text: "Text",
  TextInput: "TextInput",
  Pressable: "Pressable",
  TouchableOpacity: "Pressable",
  ScrollView: "ScrollView",
  KeyboardAvoidingView: "View",
  Switch: "Switch",
  ActivityIndicator: "ActivityIndicator",
  RefreshControl: "RefreshControl",
  Modal: "Modal",
  Image: "Image",
  FlatList: (props: Props) => list(props, (props.data as unknown[] | undefined) ?? []),
  SectionList: (props: Props) => {
    const sections = (props.sections ?? []) as { data: unknown[] }[];
    const header = props.renderSectionHeader as ((o: unknown) => unknown) | undefined;
    const item = props.renderItem as (o: unknown) => unknown;
    return host("FlatList", props, [
      props.ListHeaderComponent,
      sections.map((section) => [
        header?.({ section }),
        section.data.map((one, index) => item({ item: one, index, section })),
      ]),
      sections.length === 0 ? props.ListEmptyComponent : null,
      props.ListFooterComponent,
    ]);
  },
  StyleSheet: { create: <T>(styles: T) => styles, flatten: (s: unknown) => s, hairlineWidth: 1 },
  BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: "ios", select: (o: Props) => o.ios ?? o.default },
  Linking: {
    openURL: (url: string) => seen.openUrl(url),
    canOpenURL: async () => true,
    openSettings: () => seen.openSettings(),
  },
  ActionSheetIOS: {
    showActionSheetWithOptions: (ask: { options: string[] }, pick: (index: number) => void) =>
      seen.actionSheet(ask, pick),
  },
  Keyboard: { dismiss: () => undefined },
  AccessibilityInfo: { announceForAccessibility: () => undefined },
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 3 }),
  AppState: {
    get currentState() {
      return seen.appState;
    },
    addEventListener: (_: string, listener: (state: string) => void) => {
      seen.appListeners.add(listener);
      return { remove: () => seen.appListeners.delete(listener) };
    },
  },
});

// A string as a type gives a host element, as the native parts above do.
const host = (type: string, props: Props, children: unknown) => ({
  $$typeof: Symbol.for("react.transitional.element"),
  type,
  key: null,
  props: { ...props, data: undefined, renderItem: undefined, children },
});

function list(props: Props, data: unknown[]) {
  const item = props.renderItem as (o: unknown) => unknown;
  const empty = props.ListEmptyComponent;
  const { onEndReached, onScroll } = props;
  return host("FlatList", { onEndReached, onScroll, itemCount: data.length }, [
    part(props.ListHeaderComponent),
    data.map((one, index) => item({ item: one, index })),
    data.length === 0 ? part(empty) : null,
    part(props.ListFooterComponent),
  ]);
}

const part = (value: unknown) => (typeof value === "function" ? (value as () => unknown)() : value);

const UI_PARTS = (
  "AmountCard AmountInput Avatar CountBadge Badge BarList Button Card CardPart ChartCard Checkbox ChoiceChips ChoicePair CodeBoxes ColumnChart " +
  "CompareTable CopyRow CountField CountRow DateStepper DayCard DayNumbers DetailPage Dialog DisclosureRow DonePage EmptyRow EmptyState " +
  "FieldCard FilterChips FormNote FormPage FormScroll FramePlayer GroupCard HeadCard Icon IconButton InfoRow Input InputRow " +
  "JobRow LegacyButton ListRow Logo MoneyLines MonthGrid MoreRow NoteBox Notice NumberColumns OfferRail OutlineRows PageFooter ProblemCard PaleBlue PagePicture PersonCard " +
  "LoadingRows PageSection PasswordInput PeekOver PhoneInput PictureChoices ProgressBar QuickActions RunningChart Segmented ShareChoices SheetPage StartPage " +
  "StateCard StatStrip StepGroup StepLine StepRow StepTiles DayCardShape DayShape GapRow SwipeHint TabBar TextField RowButton TextLink WelcomePage"
).split(" ");

/** The parts that take their rows and buttons as a list: each is on its own here, so a test can read and press it. */
const listParts = {
  closeSwipedRow: () => undefined,
  DayDots: ({ days, onPick }: Props) =>
    (days as { day: string; label: string; isShown: boolean }[]).map(({ day, label, isShown }) =>
      host(
        "Button",
        { "aria-selected": isShown, onPress: () => (onPick as (day: string) => void)(day) },
        label,
      ),
    ),
  NewGroups: ({ children }: Props) => children,
  WhiteCard: ({ children }: Props) => children,
  ActionTiles: ({ actions: tiles }: Props) =>
    (tiles as Props[]).map((one) => host("ActionTile", one, null)),
  AskCard: ({ title, line, answers }: Props) => [
    host("Text", {}, title as string),
    host("Text", {}, line as string),
    ...Object.values((answers ?? {}) as Record<string, Props>).map(({ label, ...one }) =>
      host("Button", one, label as string),
    ),
  ],
  AnswerTiles: ({ answers, onAnswer, disabled, picked }: Props) =>
    (answers as { id: string; label: string; line?: string }[]).map(({ id, label, line }) =>
      host(
        "Button",
        {
          disabled,
          ...(line !== undefined && { line }),
          onPress: () => (onAnswer as (id: string) => void)(id),
          ...(picked !== undefined && { "aria-checked": picked === id }),
        },
        label,
      ),
    ),
  RangeFields: ({ label, words, from, to, error, onChange, onDone }: Props) => [
    ...(["from", "to"] as const).map((end) =>
      host(
        "Input",
        {
          label: `${label}, ${(words as Record<string, string>)[end]}`,
          value: end === "from" ? from : to,
          onChangeText: (text: string) =>
            (onChange as (next: unknown) => void)({ from, to, [end]: text }),
          onBlur: onDone,
        },
        null,
      ),
    ),
    error ? host("Text", {}, error as string) : null,
  ],
  BottomSheet: ({ children, close, ...sheet }: Props) =>
    host("BottomSheet", sheet, [children, host("IconButton", close as Props, null)]),
  BlueWelcome: ({ actions: ways, children, ...page }: Props) =>
    host("BlueWelcome", page, [
      ...(ways as Props[]).map((one) => host("Button", one, null)),
      children,
    ]),
  BluePage: ({ action, ...page }: Props) =>
    host("BluePage", page, host("Button", action as Props, null)),
  DayGrid: ({ before, after, ...grid }: Props) => host("DayGrid", grid, [before, after]),
  FactRows: ({ rows }: Props) =>
    (rows as (Props & { action?: Props; copy?: Props })[]).map(({ action: link, copy, ...row }) =>
      host("FactRow", { ...row, onPress: copy?.onPress, accessibilityLabel: copy?.spoken }, [
        copy?.done,
        link && host("RowButton", { ...link, accessibilityLabel: link.spoken }, null),
      ]),
    ),
  HistoryLine: ({ events }: Props) =>
    (events as Props[]).map(({ title, time }) =>
      host("HistoryEvent", { title, value: time }, null),
    ),
};

/** On a tab the content takes the title, which the test reads from the props. */
const tabPage = ({ children, ...page }: Props) =>
  host(
    "TabPage",
    page,
    typeof children === "function" ? children({ title: null, onScroll: undefined }) : children,
  );

/** The colors of Light, as `useColors` gives them. */
const THEME = {
  ...tokens.color.semantic,
  legacy: colors,
  stage: { back: "stage", line: "stage", words: "stage", success: "stage" },
};

export const ui = () => ({
  ...Object.fromEntries(UI_PARTS.map((name) => [name, name])),
  ...listParts,
  PressArea: "Pressable",
  PlainInput: "TextInput",
  TabPage: tabPage,
  TopFade: "TopFade",
  useWordsBack: () => undefined,
  radius,
  PHOTO_STAGE: { back: "", words: "" },
  space,
  textStyles,
  typography,
  themed: (make: (colors: unknown) => unknown) => () => make(THEME),
  useColors: () => THEME,
  useLook: () => seen.look,
  showLook: (next: unknown) => seen.showLook(next),
  haptic: () => undefined,
  tabBarRoom: () => 0,
  useRoomy: () => true,
});

/** The page that is open, on the stack of its app. */
const PAGE = "the page";
const navigation = {
  addListener: () => () => undefined,
  setOptions: () => undefined,
  dispatch: seen.dispatch,
  goBack: seen.router.back,
  getParent: () => undefined,
  getState: () => ({
    index: seen.under.length,
    routes: [...seen.under, PAGE].map((name) => ({ key: name, name })),
  }),
};

export const expoRouter = () => ({
  useRouter: () => seen.router,
  router: seen.router,
  useLocalSearchParams: () => seen.params,
  useIsFocused: () => seen.focused,
  useFocusEffect: (run: () => unknown) =>
    useEffect(() => (seen.focused ? run() : undefined), [run, seen.focused]),
  // As the real one: a plain dispatch would be held up again, only `repeat` goes on.
  usePreventRemove: (
    on: boolean,
    ask: (held: { data: { action: unknown }; repeat: () => void }) => void,
  ) => {
    useEffect(() => {
      seen.guard = {
        on,
        ask: ({ data }) => ask({ data, repeat: () => seen.dispatch(data.action) }),
      };
      return () => {
        seen.guard = { on: false, ask: () => undefined };
      };
    });
  },
  useNavigation: () => navigation,
  useRoute: () => ({ key: PAGE }),
  Redirect: "Redirect",
  Stack: { Screen: () => null },
});

export const expoLinking = () => ({ openURL: (url: string) => seen.openUrl(url) });

/** The phone's secure storage where it answers at once; it is `seen.kept`. */
export const expoSecureStore = () => ({
  AFTER_FIRST_UNLOCK: 0,
  getItem: (key: string) => seen.kept.get(key) ?? null,
  setItem: (key: string, value: string) => void seen.kept.set(key, value),
});

export const expoCrypto = () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
  getRandomBytes: (count: number) => globalThis.crypto.getRandomValues(new Uint8Array(count)),
});

/** The phone's files: nothing is written. */
export function expoFileSystem() {
  class Entry {
    exists = false;
    uri: string;
    constructor(...parts: (string | Entry)[]) {
      this.uri = parts.map((one) => (typeof one === "string" ? one : one.uri)).join("/");
    }
    create = () => undefined;
    delete = () => undefined;
    write = () => undefined;
    list() {
      return [];
    }
    static async downloadFileAsync(_url: string, to: Entry) {
      return to;
    }
  }
  return { File: Entry, Directory: Entry, Paths: { cache: "file://cache" } };
}

export const expoSharing = () => ({ shareAsync: (uri: string) => seen.share(uri) });

export const safeArea = () => ({
  SafeAreaView: "View",
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
});

export async function auth() {
  const errors = await vi.importActual<object>("../src/features/auth/api-error");
  const fields = await vi.importActual<object>("../src/features/auth/components/form-parts");
  return {
    ...fields,
    ...errors,
    api: { call: async (route: { id: string }, input: unknown) => seen.api(route.id, input) },
    useSignedIn: () =>
      seen.signedIn
        ? {
            userId: seen.userId,
            businesses: seen.businesses,
            businessesTruncated: seen.truncated,
          }
        : null,
    useOffline: () => seen.offline,
    sessionStore,
    signOut: () => seen.signOut(),
    refreshSession: async () => seen.refresh(),
    hasSavedSession: async () => seen.signedIn,
    onSignOut: () => () => undefined,
    onBeforeSignOut: () => () => undefined,
    deviceStorage: {
      ...seen.storage,
      getItem: async (key: string) => seen.kept.get(key) ?? null,
      setItem: async (key: string, value: string) => void seen.kept.set(key, value),
      removeItem: async (key: string) => void seen.kept.delete(key),
    },
  };
}

/** A button a stand-in was given as words and a press. */
const action = (props: unknown) =>
  props ? host("Button", props as Props, (props as Props).label) : null;

/** `features/invoices` for another feature: its door requires a part on first render, which node can't. */
export const invoices = () =>
  vi.importActual<object>("../src/features/invoices/components/MarkPaidCheck");

export const notPaid = async () => ({
  ...(await vi.importActual<object>("../src/features/not-paid/mark-paid")),
  ...(await vi.importActual<object>("../src/features/not-paid/components/MarkJobPaid")),
});

/** The frame of a page under a tab, with the real way back in it. */
const backPage =
  (wayBack: (parent: unknown) => unknown) =>
  ({ parent, ...page }: Props) =>
    host("TabPage", { ...page, back: wayBack(parent) }, page.children);

export async function shell() {
  const zone = await vi.importActual<object>("../src/features/shell/hooks/use-business-time-zone");
  const active = await vi.importActual<object>("../src/features/shell/hooks/use-app-active");
  const alone = await vi.importActual<object>("../src/features/shell/hooks/use-works-alone");
  const back = await vi.importActual<object>("../src/features/shell/back");
  const pageBack = await vi.importActual<
    typeof import("../src/features/shell/hooks/use-page-back")
  >("../src/features/shell/hooks/use-page-back");
  const refused = await vi.importActual<object>("../src/features/shell/refused-lists");
  const handoff = await vi.importActual<object>("../src/features/shell/sheet-handoff");
  const alertRow = await vi.importActual<object>("../src/features/shell/components/AlertRow");
  const undoToast = await vi.importActual<object>("../src/features/shell/components/UndoToast");
  const checkRow = await vi.importActual<object>("../src/features/shell/components/CheckRow");
  return {
    titleLine: (line: string | undefined, isLoading: boolean) =>
      line ?? (isLoading ? " " : undefined),
    useBusinessName: () => "Key Pro",
    ...back,
    ...pageBack,
    ...refused,
    ...handoff,
    ...alertRow,
    ...checkRow,
    ...undoToast,
    // The real one needs the phone's safe area, which is no part of a test here.
    BottomSheet: ({
      isOpen = true,
      action: link,
      footer,
      children,
      title,
      line,
      onClose,
      onDismiss,
    }: Props) =>
      isOpen
        ? host("BottomSheet", { title, body: line, onClose, onDismiss }, [
            action(link),
            children,
            footer,
          ])
        : null,
    ...zone,
    ...active,
    ...alone,
    useTabBarRoom: () => 0,
    useTabHead: () => ({ head: null, onScroll: undefined, endRoom: 0 }),
    useLockedSheetInsets: () => ({ topInset: 0, bottomInset: 0 }),
    useCloseInsets: () => ({ topInset: 0, bottomInset: 0 }),
    BackPage: backPage(pageBack.usePageBack as never),
    PhotoPage: (props: Props) => host("PhotoPage", props, null),
    NoteRow: (props: Props) => host("InputRow", props, null),
    OverPageSheet: ({ title, line, closeLabel, isBusy, onClose, children, footer }: Props) =>
      host("BottomSheet", { title, body: line }, [
        host("IconButton", { label: closeLabel, disabled: isBusy, onPress: onClose }, null),
        children,
        footer,
      ]),
    ReadNote: ({ text, line, isError, retry }: Props) =>
      host("ReadNote", { body: text, note: line, isError }, action(retry)),
    NotLoaded: ({ what, onRetry, tab }: Props) =>
      host("NotLoaded", { title: what, tab }, action({ label: "Try again", onPress: onRetry })),
    EditPage: ({ save, problem, children, ...props }: Props) =>
      host("EditPage", props, [children, problem, action(save)]),
    TabScreen: (props: Props) =>
      host("TabScreen", {}, [props.over, props.titleAction, props.children]),
  };
}

export const pickerField = () => ({
  PillRow: ({ label, text, onPress }: Props) =>
    host("Button", { label, value: text, onPress }, null),
  usePhonePicker: () => ({ open: () => undefined, element: null }),
  /** Typed as "2026-12-28"; the real one opens the phone's picker. */
  PickerField: ({ label, text, error, onPick }: Props) =>
    host(
      "Input",
      {
        label,
        value: text,
        error,
        onChangeText: (day: string) => (onPick as (d: Date) => void)(new Date(`${day}T00:00:00`)),
      },
      null,
    ),
});

export async function search() {
  return {
    ...(await vi.importActual<object>("../src/features/search/search-box")),
    ...(await vi.importActual<object>("../src/features/search/components/SearchBox")),
    JobsList: () => null,
    ChooseButton: () => null,
  };
}

/** The mascot and the 3D things, by name. */
export const brand = () => ({
  Mascot: "Mascot",
  ThingCard: ({ thing, title, body, children, isAnnounced }: Props) =>
    host("ThingCard", { thing, title, body, isAnnounced }, children),
});

export async function newJob() {
  return {
    ...(await vi.importActual<object>("../src/features/new-job/routes")),
    ...(await vi.importActual<object>("../src/features/new-job/hooks/use-new-job-action")),
    UnfinishedJobs: () => null,
  };
}

// --- The stand-in renderer. ---

const ids = new WeakMap<object, number>();
let nextId = 0;
const idOf = (type: object) => {
  if (!ids.has(type)) ids.set(type, nextId++);
  return ids.get(type);
};

// Props that are words on screen, in the order they are read; `note` is under the content.
const WORDS =
  "title titleEnd subtitle lead line body failed count label value amount error hint words";
/** In the order the part shows them. */
const OWN_ORDER: Record<string, string> = { AmountCard: "label amount line" };
const SLOTS = ["backEnd", "start", "end", "action", "labelEnd", "footer", "picture", "children"];

function walk(root: Root, value: unknown, path: string, used: Set<string>): Node[] {
  if (value === null || value === undefined || typeof value === "boolean") return [];
  if (typeof value === "string" || typeof value === "number") return [String(value)];
  if (Array.isArray(value)) {
    return value.flatMap((one, i) =>
      walk(root, one, `${path}.${(one as { key?: string } | null)?.key ?? i}`, used),
    );
  }
  const { type, props } = value as { type: unknown; props: Props };
  if (typeof type === "function") return walkComponent(root, type, props, path, used);
  if (typeof type !== "string") return walk(root, props.children, `${path}>f`, used);
  if ((type === "Modal" || type === "Dialog") && props.visible === false) return [];

  const kids = [
    ...actions(type, props),
    ...ownWords(type, props),
    ...slotsOf(type).flatMap((name) => {
      const slot = typeof props[name] === "function" ? part(props[name]) : props[name];
      return walk(root, slot, `${path}>${type}.${name}`, used);
    }),
    ...(typeof props.note === "string" ? [props.note] : []),
  ];
  const joined = type === "Text" && kids.every((kid) => typeof kid === "string");
  return [{ type, props, kids: joined ? [kids.join("")] : kids }];
}

/** A component of our own: run it with its cells, then walk what it gave. */
function walkComponent(
  root: Root,
  type: object,
  props: Props,
  path: string,
  used: Set<string>,
): Node[] {
  const at = `${path}>${idOf(type)}`;
  const instance = root.instances.get(at) ?? { cells: [], next: 0 };
  root.instances.set(at, instance);
  used.add(at);
  instance.next = 0;
  current = instance;
  const out = (type as (p: Props) => unknown)(props);
  current = undefined;
  return walk(root, out, at, used);
}

// The `action` of a sheet or a state card is words with a press; a group card's is an element.
const TAKES_WORDS = [
  "SheetPage",
  "ThingCard",
  "NotLoaded",
  "ProblemCard",
  "StateCard",
  "DayCard",
  "JobRow",
];
const slotsOf = (type: string) =>
  SLOTS.filter(
    (name) =>
      !(name === "action" && TAKES_WORDS.includes(type)) && !(name === "end" && type === "JobRow"),
  );

/** Words with a press that a page or a dialog takes as an object. */
function actions(type: string, props: Props): Node[] {
  const back = type === "DetailPage" ? { label: props.backLabel, onPress: props.onBack } : null;
  const all = [
    back,
    props.back,
    TAKES_WORDS.includes(type) ? props.action : null,
    props.main,
    props.second,
    type === "StepGroup" ? props.more : null,
  ];
  return (all as ({ label?: string; onPress?: unknown } | null | undefined)[]).flatMap((one) =>
    one?.label && one.onPress ? [{ type: "Action", props: { ...one }, kids: [one.label] }] : [],
  );
}

/** The words a part of the design system takes as props. */
function ownWords(type: string, props: Props): string[] {
  const own = (OWN_ORDER[type] ?? WORDS)
    .split(" ")
    .map((name) => props[name])
    .filter((word) => typeof word === "string" || typeof word === "number")
    .map(String);
  const many = [props.items, props.columns].flatMap((list) =>
    Array.isArray(list) ? (list as Props[]).flatMap((one) => [one.label, one.value]) : [],
  );
  // MoneyLines: only its lines have an amount.
  const money = (Array.isArray(props.lines) ? (props.lines as Props[]) : []).flatMap((one) =>
    typeof one.amount === "string" ? [one.label, one.amount] : [],
  );
  // JobRow: its end is words, not a part.
  const end = type === "JobRow" ? (props.end as Props | undefined) : undefined;
  return [
    ...own,
    ...[...many, ...money, end?.top, end?.under].filter(
      (word): word is string => typeof word === "string",
    ),
  ];
}

function renderRoot(root: Root) {
  const used = new Set<string>();
  root.nodes = walk(root, root.element(), "r", used);
  for (const [at, instance] of root.instances) {
    if (used.has(at)) continue;
    for (const one of instance.cells) if (typeof one.cleanup === "function") one.cleanup();
    root.instances.delete(at);
  }
  for (const run of effects.splice(0)) run();
}

/** Renders until answers, timers of 0 ms and effects have nothing left to change. */
export async function settle(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
  for (let turn = 0; turn < 12; turn++) {
    for (const root of roots) renderRoot(root);
    await vi.advanceTimersByTimeAsync(0);
  }
  for (const root of roots) renderRoot(root);
}

const flat = (nodes: Node[]): Exclude<Node, string>[] =>
  nodes.flatMap((node) => (typeof node === "string" ? [] : [...flat(node.kids), node]));
const wordsOf = (nodes: Node[]): string[] =>
  nodes.flatMap((node) => (typeof node === "string" ? [node] : wordsOf(node.kids)));

/** The words a part shows in v4's red, or none. */
function redWords({ type, props, kids }: Exclude<Node, string>): string[] {
  if (type === "ReadNote") return props.isError ? [String(props.body)] : [];
  const styles = [props.style].flat(9) as ({ color?: string } | null | undefined)[];
  const color = styles.reduce<unknown>((last, one) => one?.color || last, undefined);
  const isRed =
    (type === "FormNote" && props.tone === "error") ||
    (type === "TextLink" && props.tone === "danger") ||
    (type === "Text" && color === tokens.color.semantic.status.danger);
  return isRed ? wordsOf(kids) : [];
}

const FIELDS = ["CountField", "Input", "InputRow", "PasswordInput", "PhoneInput", "TextField"];
const OLD = ["LegacyButton", "StateCard", "Notice", "TextField"];

export type Page = ReturnType<typeof page>;

function page(root: Root) {
  const all = () => flat(root.nodes);
  const pressables = (label: string) =>
    all().filter(
      ({ props, kids }) =>
        typeof props.onPress === "function" &&
        (props.accessibilityLabel === label ||
          props["aria-label"] === label ||
          wordsOf(kids).includes(label)),
    );
  const field = (label: string) =>
    all().find((node) => FIELDS.includes(node.type) && node.props.label === label);
  const parts = (type: string) =>
    all()
      .filter((node) => node.type === type)
      .map((node) => node.props);
  /** The choices of a form field and of a filter row. */
  const chips = () => [
    ...parts("FilterChips").flatMap(({ chips: filters, onPress }) =>
      (filters as { label: string; id: string }[]).map(({ label, id }) => ({
        label,
        pick: () => (onPress as (id: string) => void)(id),
      })),
    ),
    ...parts("ChoiceChips").flatMap(({ choices, onPick }) =>
      (choices as { label: string; value: string }[]).map(({ label, value }) => ({
        label,
        pick: () => (onPick as (value: string) => void)(value),
      })),
    ),
  ];
  return {
    /** Every part on screen, the inner ones first, for what the words don't say. */
    all,
    words: () => wordsOf(root.nodes),
    text: () => wordsOf(root.nodes).join(" | "),
    /** True when `value` is read right after `label`. */
    reads: (label: string, value: string) =>
      wordsOf(root.nodes).some((word, i, list) => word === label && list[i + 1] === value),
    /** How many items the list was given: only these are drawn one by one as it scrolls. */
    listItems: () => all().find((node) => node.type === "FlatList")?.props.itemCount,
    has: (type: string) => all().some((node) => node.type === type),
    canPress: (label: string) => pressables(label).length > 0,
    async press(label: string) {
      const target = pressables(label)[0];
      if (!target) throw new Error(`nothing to press says "${label}": ${this.text()}`);
      if (!target.props.disabled && !target.props.loading) (target.props.onPress as () => void)();
      await settle();
    },
    rows: () =>
      all()
        .filter((node) => node.type === "ListRow")
        .map(({ props, kids }) => ({
          title: props.title as string,
          line: props.line as string | undefined,
          end:
            (props.amount as string | undefined) ??
            (wordsOf(kids.filter((kid) => typeof kid !== "string")).join(" ") || undefined),
        })),
    /** What the ListRow with this title was given. */
    row: (title: string) => parts("ListRow").find((props) => props.title === title),
    /** What every part of this kind was given, in order. */
    parts,
    /** What the button with these words was given. */
    button: (label: string) =>
      all().find(
        ({ type, kids }) =>
          ["Button", "LegacyButton"].includes(type) && wordsOf(kids).includes(label),
      )?.props,
    /** Every word shown in red. */
    red: () => all().flatMap(redWords),
    /** Presses `label` inside the ListRow that has these words. */
    async pressIn(words: string, label: string) {
      const row = all().find(
        (node) => node.type === "ListRow" && wordsOf(node.kids).includes(words),
      );
      const target = flat(row?.kids ?? []).find(
        ({ props, kids }) => typeof props.onPress === "function" && wordsOf(kids).includes(label),
      );
      if (!target) throw new Error(`no row "${words}" with "${label}": ${this.text()}`);
      (target.props.onPress as () => void)();
      await settle();
    },
    /** Where a page that shows nothing sends the person. */
    redirect: () => parts("Redirect")[0]?.href,
    icons: () => [
      ...parts("Icon").map(({ name }) => name),
      ...all().map(({ props }) => props.icon),
    ],
    /** Parts of the old kit still on the page. */
    oldKit: () => [...new Set(all().map(({ type }) => type))].filter((type) => OLD.includes(type)),
    /** How many parts are read out at once. */
    alerts: () =>
      all().filter(({ props }) => (props.accessibilityRole ?? props.role) === "alert").length,
    chips: () => chips().map(({ label }) => label),
    async pick(label: string) {
      const chip = chips().find((one) => one.label === label);
      if (!chip) throw new Error(`no chip "${label}": ${this.text()}`);
      chip.pick();
      await settle();
    },
    switches: () =>
      parts("Switch").map((props) => ({
        label: props.accessibilityLabel ?? props["aria-label"],
        on: props.value,
        disabled: Boolean(props.disabled),
      })),
    async toggle(label: string, on: boolean) {
      const found = parts("Switch").find(
        (props) => (props.accessibilityLabel ?? props["aria-label"]) === label,
      );
      if (!found) throw new Error(`no switch "${label}": ${this.text()}`);
      if (!found.disabled) (found.onValueChange as (on: boolean) => void)(on);
      await settle();
    },
    async typeCode(digits: string) {
      const boxes = parts("CodeBoxes")[0];
      if (!boxes) throw new Error(`no code boxes: ${this.text()}`);
      (boxes.onChange as (digits: string) => void)(digits);
      await settle();
    },
    field: (label: string) => field(label)?.props,
    async type(label: string, text: string) {
      const input = field(label);
      if (!input) throw new Error(`no field "${label}": ${this.text()}`);
      (input.props.onChangeText as (t: string) => void)(text);
      await settle();
    },
    /** To the end of whatever scrolls. Does not wait, so a second scroll can come first. */
    scrollToEnd() {
      const event = {
        nativeEvent: {
          contentOffset: { x: 0, y: 10_000 },
          layoutMeasurement: { width: 390, height: 800 },
          contentSize: { width: 390, height: 10_800 },
        },
      };
      for (const { props } of all()) {
        (props.onEndReached as (() => void) | undefined)?.();
        for (const name of ["onScroll", "onScrollEndDrag", "onMomentumScrollEnd"]) {
          (props[name] as ((e: unknown) => void) | undefined)?.(event);
        }
      }
      for (const one of roots) renderRoot(one);
    },
    /** The person leaves this screen; the others stay open. */
    async close() {
      roots = roots.filter((one) => one !== root);
      cleanUp(root);
      await settle(1);
    },
  };
}

function cleanUp(root: Root) {
  for (const { cells } of root.instances.values()) {
    for (const { cleanup } of cells) if (typeof cleanup === "function") cleanup();
  }
}

/** Opens a route (or any component) beside the ones already open; they share one query client. */
export async function open(component: unknown, params: Record<string, string> = {}) {
  const root: Root = {
    element: () => {
      seen.params = params;
      return { type: component, props: {}, key: null };
    },
    instances: new Map(),
    nodes: [],
  };
  roots.push(root);
  await settle();
  return page(root);
}

/** The person leaves every screen. */
export async function leave() {
  for (const root of roots) cleanUp(root);
  roots = [];
  await settle(1);
}

/** The screen goes behind another one, or the app to the back, and comes to the front again. */
export async function backToFront(what: "screen" | "app") {
  for (const front of [false, true]) {
    if (what === "screen") seen.focused = front;
    else {
      seen.appState = front ? "active" : "background";
      for (const listener of seen.appListeners) listener(seen.appState);
    }
    await settle();
  }
}

/**
 * The phone is in this time zone now; call it again for a trip. A formatter that is given no zone uses
 * the phone's, as on a phone. End the test with `vi.unstubAllGlobals()`.
 */
export function phoneIn(timeZone: string) {
  vi.unstubAllGlobals();
  // It is called with and without `new`.
  type Args = [string?, Intl.DateTimeFormatOptions?];
  const make = (Real: typeof Intl.DateTimeFormat, [locale, options]: Args) =>
    new Real(locale, { timeZone, ...options });
  const DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
    construct: (real, args) => make(real, args as Args),
    apply: (real, _, args) => make(real, args as Args),
  });
  vi.stubGlobal("Intl", Object.create(Intl, { DateTimeFormat: { value: DateTimeFormat } }));
}

export async function start(now: string) {
  const { QueryClient } = await vi.importActual<Query>("@tanstack/react-query");
  vi.useFakeTimers({ now: new Date(now) });
  roots = [];
  effects = [];
  seen.focused = true;
  seen.signedIn = true;
  seen.userId = PERSON;
  seen.truncated = false;
  seen.offline = false;
  seen.behind = true;
  seen.kept.clear();
  seen.openSettings.mockClear();
  seen.actionSheet.mockReset();
  seen.share.mockClear();
  seen.signOut.mockClear();
  seen.refresh.mockReset();
  seen.guard = { on: false, ask: () => undefined };
  seen.dispatch.mockReset();
  seen.appState = "active";
  seen.appListeners.clear();
  seen.openUrl.mockReset().mockImplementation(async () => undefined);
  for (const spy of [...Object.values(seen.router), ...Object.values(seen.storage)]) {
    if (vi.isMockFunction(spy)) spy.mockReset();
  }
  seen.client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}
