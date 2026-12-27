// Web Tooltip: the name of an icon button, or a text that is cut. On hover after a moment, and at once from the
// keyboard; Escape closes it. A finger has no hover, so nothing may be said only here.
import {
  type ComponentType,
  cloneElement,
  lazy,
  type ReactElement,
  Suspense,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { TooltipWordsProps } from "./TooltipWords";

/** A file that can't load costs only the tooltip. */
const TooltipWords = lazy(
  (): Promise<{ default: ComponentType<TooltipWordsProps> }> =>
    import("./TooltipWords").then(
      (file) => ({ default: file.TooltipWords }),
      () => ({ default: () => null }),
    ),
);

type Handler = (event: SyntheticEvent<Element>) => void;
type Handlers = Partial<
  Record<
    "onPointerEnter" | "onPointerLeave" | "onPointerDown" | "onClick" | "onFocus" | "onBlur",
    Handler
  >
>;

export type TooltipProps = Omit<TooltipWordsProps, "over" | "onEscape"> & {
  /** Only when the element's own text doesn't fit it. */
  onlyIfCut?: boolean;
  /** Milliseconds of hover first (400). */
  delay?: number;
  /** One element; it keeps its own name for screen readers and its own handlers. */
  // biome-ignore lint/suspicious/noExplicitAny: any element that takes pointer and focus handlers
  children: ReactElement<any>;
};

/** Going from one to the next, the next shows at once. */
const NEXT_MS = 300;
let lastShown = 0;

export function Tooltip({
  words,
  more,
  onlyIfCut = false,
  side = "top",
  delay = 400,
  children,
}: TooltipProps) {
  const [over, setOver] = useState<Element | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setOver((now) => {
      if (now) lastShown = Date.now();
      return null;
    });
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (element: Element, wait: number) => {
    if (onlyIfCut && element.scrollWidth <= element.clientWidth) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOver(element), wait);
  };
  const own: Required<Handlers> = {
    onPointerEnter: (event) => {
      if ((event.nativeEvent as PointerEvent).pointerType === "touch") return;
      show(event.currentTarget, Date.now() - lastShown < NEXT_MS ? 0 : delay);
    },
    onPointerLeave: hide,
    onPointerDown: hide,
    // Enter and Space press too.
    onClick: hide,
    onFocus: (event) => {
      if (event.currentTarget.matches(":focus-visible")) show(event.currentTarget, 0);
    },
    onBlur: hide,
  };
  return (
    <>
      {cloneElement(children, both(children.props as Handlers, own))}
      {over ? (
        <Suspense fallback={null}>
          <TooltipWords {...{ words, more, side, over }} onEscape={hide} />
        </Suspense>
      ) : null}
    </>
  );
}

/** The element's own handlers first, then the tooltip's. */
function both(theirs: Handlers, own: Required<Handlers>): Handlers {
  const names = Object.keys(own) as (keyof Handlers)[];
  return Object.fromEntries(
    names.map((name) => [
      name,
      (event: SyntheticEvent<Element>) => {
        theirs[name]?.(event);
        own[name](event);
      },
    ]),
  );
}
