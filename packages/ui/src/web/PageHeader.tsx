// Web PageHeader (Ledger v4.4): the page's one <h1>, a subtitle under it, actions at the end.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";

/** The page's title, for a dialog whose opener goes away with no panel open (`returnTo`). */
export const pageHeading = (): HTMLElement | null => document.querySelector("h1");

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
  /** One short button and a short title: on a phone too they share the row. */
  isOneRow?: boolean;
  /** A phone's window: a small round button that stays beside the title, whatever is under it (the bell). */
  corner?: ReactNode;
};

export function PageHeader({
  title,
  eyebrow,
  avatar,
  badge,
  subtitle,
  actions,
  isOneRow = false,
  corner,
}: PageHeaderProps) {
  // Not a tab stop: it only takes the focus when a dialog gives it (`pageHeading`).
  const heading = (
    <h1
      tabIndex={-1}
      className="m-0 text-heading-1 text-text-primary outline-none phone:text-[34px] phone:leading-[41px] phone:font-[700]"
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
      {subtitle ? <p className="m-0 text-body-small text-text-secondary">{subtitle}</p> : null}
    </>
  );
  const hasCorner = Boolean(corner);
  const isAlone = !isOneRow && !hasCorner;
  const top = (
    <div
      className={cn(
        "flex min-w-0 flex-[1_1_200px] flex-col gap-1",
        hasCorner && "gap-0",
        isAlone && "max-[600px]:basis-full",
      )}
    >
      {eyebrow ? <div className="text-body-small text-text-secondary">{eyebrow}</div> : null}
      {avatar ? (
        <div className="mt-1 flex items-center gap-4">
          {/* The title already says the name. */}
          <span aria-hidden="true" className="flex">
            <Avatar name={avatar} className="size-15 text-title" />
          </span>
          <div className="min-w-0 wrap-anywhere">{named}</div>
        </div>
      ) : (
        named
      )}
    </div>
  );
  const buttons = actions ? (
    <div className="flex max-w-full flex-wrap items-center gap-3">{actions}</div>
  ) : null;
  return (
    <header className="m-0 mb-8 phone:mb-4 box-border flex flex-wrap items-start justify-between gap-4 font-sans">
      {hasCorner ? (
        <div
          className={cn(
            "flex basis-full gap-3",
            eyebrow === undefined ? "items-start" : "items-end",
          )}
        >
          {top}
          {isOneRow ? buttons : null}
          {corner}
        </div>
      ) : (
        top
      )}
      {hasCorner && isOneRow ? null : buttons}
    </header>
  );
}
