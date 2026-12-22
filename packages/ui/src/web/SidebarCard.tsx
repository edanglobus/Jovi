// Web SidebarCard (Ledger v4.4): avatar, name and a detail line. Bordered for the business on
// top, plain for the user at the bottom.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";

export type SidebarCardProps = {
  /** Read aloud by the avatar; its first letters show in it. */
  name: string;
  /** A second, quieter line: the role or the email. */
  detail?: string;
  /** At the end of the row (a chevron or a menu). */
  trailing?: ReactNode;
  /** Avatar only. */
  collapsed?: boolean;
  /** The 1 px card with radius 12. */
  bordered?: boolean;
};

export function SidebarCard({
  name,
  detail,
  trailing,
  collapsed = false,
  bordered = false,
}: SidebarCardProps) {
  return (
    <div
      className={cn(
        "m-0 box-border flex min-w-0 items-center gap-2.5 font-sans",
        bordered && "rounded-card border border-border-default p-2.5",
        collapsed && "justify-center",
      )}
    >
      <Avatar name={name} size="sm" />
      {collapsed ? null : (
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] leading-[18px] font-[600] text-text-primary">
            {name}
          </span>
          {detail ? (
            <span className="truncate text-caption text-text-secondary">{detail}</span>
          ) : null}
        </div>
      )}
      {collapsed ? null : trailing}
    </div>
  );
}
