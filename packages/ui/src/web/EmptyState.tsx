// Web EmptyState (design v4 web-jobs-empty): nothing to show yet, or no match for a filter.
// The caller passes the action buttons as children.
import type { ReactNode } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type EmptyStateProps = {
  title: string;
  /** One or two short lines under the title. */
  body?: string;
  /** In a round tile above the title; leave out for the small "no match" look. */
  icon?: IconName;
  /** A big picture in place of the icon, with bigger words: a page's own first empty state. */
  picture?: ReactNode;
  /** The actions, in a row (a secondary Button and a tertiary one). */
  children?: ReactNode;
  className?: string;
};

export function EmptyState({ title, body, icon, picture, children, className }: EmptyStateProps) {
  const hasPicture = picture !== undefined;
  return (
    <section
      className={cn(
        "m-0 box-border flex flex-col items-center gap-2 px-6 py-12 text-center font-sans pictured:rounded-card pictured:bg-bg-card",
        className,
      )}
    >
      {hasPicture ? (
        <div className="-mt-6 -mb-4 [&>img]:h-auto [&>img]:max-w-full">{picture}</div>
      ) : null}
      {icon && !hasPicture ? (
        <span
          aria-hidden="true"
          className="mb-2 flex size-14 items-center justify-center rounded-full bg-bg-selected text-text-primary"
        >
          <Icon name={icon} size={24} />
        </span>
      ) : null}
      <h2
        className={cn(
          "m-0 text-pretty text-text-primary",
          hasPicture ? "text-heading-1" : "text-title",
        )}
      >
        {title}
      </h2>
      {body ? (
        <p
          className={cn(
            "m-0 text-text-secondary",
            hasPicture ? "max-w-[440px] text-balance text-body" : "max-w-[420px] text-body-small",
          )}
        >
          {body}
        </p>
      ) : null}
      {children ? <div className="mt-4 flex items-center gap-3">{children}</div> : null}
    </section>
  );
}
