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
  /** The actions, in a row (a secondary Button and a tertiary one). */
  children?: ReactNode;
  className?: string;
};

export function EmptyState({ title, body, icon, children, className }: EmptyStateProps) {
  return (
    <section
      className={cn(
        "m-0 box-border flex flex-col items-center gap-2 px-6 py-12 text-center font-sans",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="mb-2 flex size-14 items-center justify-center rounded-full bg-bg-selected text-text-primary"
        >
          <Icon name={icon} size={24} />
        </span>
      ) : null}
      <h2 className="m-0 text-title text-text-primary">{title}</h2>
      {body ? (
        <p className="m-0 max-w-[420px] text-body-small text-text-secondary">{body}</p>
      ) : null}
      {children ? <div className="mt-4 flex items-center gap-3">{children}</div> : null}
    </section>
  );
}
