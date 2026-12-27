// Web EmptyRow (design/v4/empty-states): the first row of a list or table with nothing in it yet.
// It says what goes there and holds the one next step. Outline rows of `OutlineRows` go under it.
import type { ReactNode } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type EmptyRowProps = {
  title: string;
  body?: string | undefined;
  icon?: IconName;
  /** `done`: good news, nothing waits. A green check, no dashes. */
  tone?: "next" | "done";
  /** One button, or none. */
  children?: ReactNode;
};

export function EmptyRow({ title, body, icon = "plus", tone = "next", children }: EmptyRowProps) {
  const isDone = tone === "done";
  return (
    <div className="@container font-sans">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-4 @min-[400px]:px-[var(--empty-row-x,20px)]">
        <span
          aria-hidden="true"
          className={cn(
            "box-border flex size-10 shrink-0 items-center justify-center rounded-full",
            isDone
              ? "bg-status-success-bg text-status-success"
              : "border-[1.5px] border-dashed border-text-tertiary text-text-secondary",
          )}
        >
          <Icon name={isDone ? "check" : icon} size={18} />
        </span>
        <div className="min-w-0 flex-1 basis-48 text-start">
          <p className="m-0 text-body font-[600] text-text-primary">{title}</p>
          {body ? (
            <p className="m-0 text-body-small text-pretty text-text-tertiary">{body}</p>
          ) : null}
        </div>
        {children ? <div className="flex shrink-0 flex-wrap gap-2">{children}</div> : null}
      </div>
    </div>
  );
}
