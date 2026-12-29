// A chart's row or column: a link to what it counts, or a plain box when there is nothing to open.
import { type AnchorHTMLAttributes, cloneElement, type ReactElement, type ReactNode } from "react";
import { cn } from "./cn";
import { ROW_HOVER } from "./layer";

/** The app's router link element; it gets the href, name and classes. Default `<a>`. */
export type ChartLinkRender = ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;

const FOCUS = "outline-none focus-visible:ring-4 focus-visible:ring-focus-ring";

export function ChartLink({
  href,
  name,
  describedBy,
  focusable = false,
  render,
  className,
  children,
}: {
  href?: string | undefined;
  /** The link's name; it hides the words inside from screen readers. */
  name?: string | undefined;
  /** Ids of those words, so they are still read. */
  describedBy: string;
  /** The keyboard reaches the plain box too: it shows more on focus. */
  focusable?: boolean;
  render?: ChartLinkRender | undefined;
  className: string;
  children: ReactNode;
}) {
  if (href === undefined) {
    const stop = focusable && {
      tabIndex: 0,
      role: "group",
      "aria-labelledby": describedBy,
      className: cn(className, "rounded-control", FOCUS),
    };
    return (
      <div className={className} {...stop}>
        {children}
      </div>
    );
  }
  const props: AnchorHTMLAttributes<HTMLAnchorElement> = {
    href,
    "aria-label": name,
    "aria-describedby": describedBy,
    className: cn(className, "rounded-control text-inherit no-underline", ROW_HOVER, FOCUS),
    children,
  };
  return render ? cloneElement(render, props) : <a {...props} />;
}

/** A bar's length: `size` 0 to 1 as a percent. */
export const barPercent = (size: number) => `${Math.round(size * 100)}%`;

/** The full blue for the one bar that matters, a light one for the rest. */
export const barTone = (top: boolean) => (top ? "bg-chart-kept" : "bg-chart-light");

/**
 * How a part of an amount is drawn: money kept, techs' pay, parts; light and late for money that
 * waits a short or too long time. Never by color alone.
 */
export type ChartTone = "solid" | "striped" | "gray" | "light" | "late";

export const CHART_TONES: Record<ChartTone, string> = {
  solid: "bg-chart-kept",
  striped:
    "bg-chart-card-tint [background-image:repeating-linear-gradient(135deg,var(--color-chart-stripe)_0_2px,transparent_2px_5px)]",
  gray: "bg-chart-parts",
  light: "bg-chart-light",
  late: "bg-chart-late",
};

/** The small square that ties words to a part of a chart; the words say the rest. */
export function ToneSquare({ tone }: { tone: ChartTone }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-3.5 shrink-0 rounded-[4px]", CHART_TONES[tone])}
    />
  );
}
