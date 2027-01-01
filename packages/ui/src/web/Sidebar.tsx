// Web Sidebar (Ledger v4.4): full height, sticky, white with a 1 px end line. Top (logo, card),
// the items, and a bottom part pinned to the bottom (Settings, the user). max-h-full: a parent
// with a set height (a story) caps it; the app's page has none, so it stays the window's height.
import type { ReactNode } from "react";
import { cn } from "./cn";

export type SidebarProps = {
  /** Names the `<nav>` for screen readers. */
  label: string;
  /** 72 wide instead of 264. The caller passes collapsed items too. */
  collapsed?: boolean;
  top?: ReactNode;
  /** The items (NavItem). */
  children: ReactNode;
  bottom?: ReactNode;
};

export function Sidebar({ label, collapsed = false, top, children, bottom }: SidebarProps) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "sticky top-0 m-0 box-border flex h-screen max-h-full look:h-dvh shrink-0 flex-col gap-4 overflow-y-auto border-e border-border-default bg-bg-surface p-3 font-sans",
        collapsed ? "w-18" : "w-66 min-w-[212px]",
      )}
    >
      {top ? <div className="flex flex-col gap-4">{top}</div> : null}
      <div className="flex flex-col gap-0.5">{children}</div>
      {bottom ? <div className="mt-auto flex flex-col gap-2">{bottom}</div> : null}
    </nav>
  );
}
