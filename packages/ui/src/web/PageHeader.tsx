// Web PageHeader (Ledger v4.4): the page's one <h1>, a subtitle under it, actions at the end.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";

/** The page's title, for a dialog whose opener goes away with no panel open (`returnTo`). */
export const pageHeading = (): HTMLElement | null => document.querySelector("h1");

/** Tells the page how high its top is, for what sticks under it (`--page-top`). */
function measureTop(top: HTMLElement | null) {
  if (!top || typeof ResizeObserver === "undefined") return;
  const { style } = document.documentElement;
  const sizes = new ResizeObserver(() =>
    style.setProperty("--page-top", `${Math.floor(top.offsetHeight)}px`),
  );
  sizes.observe(top);
  return () => {
    sizes.disconnect();
    style.removeProperty("--page-top");
  };
}

/** The new look in a wide window (B952): low, and it stays while the page scrolls under it. */
const STAYS =
  "wide:sticky wide:top-0 wide:z-20 wide:-mx-(--space-xl) wide:mb-3 wide:bg-(--page-fill,var(--color-bg-page)) wide:px-(--space-xl) wide:py-3";

export type PageHeaderProps = {
  title: string;
  /** Above the title: the way back, e.g. "Jobs / #1042". */
  eyebrow?: ReactNode;
  /** A person's page: their name, for the Avatar before the title. */
  avatar?: string;
  /** Beside the title: a Badge. */
  badge?: ReactNode;
  subtitle?: string;
  /** Buttons in a row at the end, top aligned with the title; under it on a phone (B416) or with no room. */
  actions?: ReactNode;
  /** What works on the page's list: its views, dates, search. Under the title; in the new look on its row with room. */
  tools?: ReactNode;
  /** One short button and a short title: on a phone too they share the row. */
  isOneRow?: boolean;
  /** A phone's window: a small round button that stays beside the title, whatever is under it (the bell). */
  corner?: ReactNode;
};

/** The way back, the title with its badge, and the line under it. */
function Top({
  title,
  eyebrow,
  avatar,
  badge,
  subtitle,
  className,
}: Pick<PageHeaderProps, "title" | "eyebrow" | "avatar" | "badge" | "subtitle"> & {
  className: string;
}) {
  // Not a tab stop: it only takes the focus when a dialog gives it (`pageHeading`).
  const heading = (
    <h1
      tabIndex={-1}
      className="m-0 text-heading-1 text-text-primary outline-none wide:text-heading-2 wide:leading-7 phone:text-[34px] phone:leading-[41px] phone:font-[700]"
    >
      {title}
    </h1>
  );
  const named = (
    <>
      {badge ? (
        <div className="flex flex-wrap items-center gap-x-5">
          {heading}
          {badge}
        </div>
      ) : (
        heading
      )}
      {subtitle ? (
        <p
          className={cn(
            "m-0 text-body-small text-text-secondary wide:truncate wide:leading-[18px]",
            // The way back is over the title: a third line would move the buttons.
            eyebrow !== undefined && "wide:hidden",
          )}
        >
          {subtitle}
        </p>
      ) : null}
    </>
  );
  return (
    <div className={className}>
      {eyebrow === undefined ? null : (
        <div className="text-body-small text-text-secondary">{eyebrow}</div>
      )}
      {avatar ? (
        <div className="mt-1 flex items-center gap-4 wide:gap-3">
          {/* The title already says the name. */}
          <span aria-hidden="true" className="flex">
            <Avatar name={avatar} className="size-15 text-title wide:size-11 wide:text-body" />
          </span>
          <div className="min-w-0 wrap-anywhere">{named}</div>
        </div>
      ) : (
        named
      )}
    </div>
  );
}

export function PageHeader({
  actions,
  tools,
  isOneRow = false,
  corner,
  ...words
}: PageHeaderProps) {
  const hasCorner = Boolean(corner);
  const top = (
    <Top
      {...words}
      className={cn(
        "flex min-w-0 flex-[1_1_200px] flex-col gap-1 wide:gap-0",
        hasCorner && "gap-0",
        !isOneRow && !hasCorner && "max-[600px]:basis-full",
        Boolean(tools) && "wide:@min-[960px]:flex-none",
      )}
    />
  );
  const buttons = actions ? (
    <div className="flex max-w-full flex-wrap items-center gap-3 wide:order-2 wide:gap-2">
      {actions}
    </div>
  ) : null;
  const hasTools = Boolean(tools);
  const header = (
    <header
      className={cn(
        "m-0 box-border flex flex-wrap items-start justify-between gap-4 font-sans wide:min-h-[46px] wide:items-center wide:gap-x-3 wide:gap-y-2",
        hasTools && "mb-6 phone:mb-4 wide:mb-0",
      )}
    >
      {hasCorner ? (
        <div className={cn("flex basis-full items-start gap-3")}>
          {top}
          {isOneRow ? buttons : null}
          {corner}
        </div>
      ) : (
        top
      )}
      {hasCorner && isOneRow ? null : buttons}
      {hasTools ? <Tools>{tools}</Tools> : null}
    </header>
  );
  // The same root with and without tools: tabs that come with the data must not take the focus from the title.
  return (
    <div
      ref={measureTop}
      // By the room of the page, also beside an open panel.
      className={cn(hasTools ? "@container" : "mb-8 phone:mb-4", STAYS)}
    >
      {header}
    </div>
  );
}

/** After the buttons, so it is the first to take a second row. */
const Tools = ({ children }: { children: ReactNode }) => (
  <div className="mt-4 min-w-0 basis-full phone:mt-0 wide:order-3 wide:mt-0 wide:@min-[960px]:order-1 wide:@min-[960px]:flex-[1_1_0]">
    {children}
  </div>
);
