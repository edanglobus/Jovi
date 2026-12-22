// A chart's row or column: a link to what it counts, or a plain box when there is nothing to open.
import { type AnchorHTMLAttributes, cloneElement, type ReactElement, type ReactNode } from "react";
import { cn } from "./cn";

/** The app's router link element; it gets the href, name and classes. Default `<a>`. */
export type ChartLinkRender = ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;

export function ChartLink({
  href,
  name,
  describedBy,
  render,
  className,
  children,
}: {
  href?: string | undefined;
  /** The link's name; it hides the words inside from screen readers. */
  name?: string | undefined;
  /** Ids of those words, so they are still read. */
  describedBy: string;
  render?: ChartLinkRender | undefined;
  className: string;
  children: ReactNode;
}) {
  if (href === undefined) return <div className={className}>{children}</div>;
  const props: AnchorHTMLAttributes<HTMLAnchorElement> = {
    href,
    "aria-label": name,
    "aria-describedby": describedBy,
    className: cn(
      className,
      "rounded-control text-inherit no-underline outline-none hover:bg-bg-hover focus-visible:ring-4 focus-visible:ring-focus-ring",
    ),
    children,
  };
  return render ? cloneElement(render, props) : <a {...props} />;
}

/** A bar's length: `size` 0 to 1 as a percent. */
export const barPercent = (size: number) => `${Math.round(size * 100)}%`;

/** Ink for the one bar that matters, warm gray for the rest. Never blue: that is for links. */
export const barTone = (top: boolean) => (top ? "bg-text-primary" : "bg-border-strong");
