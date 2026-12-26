// A file of its own: the web's first load has this line (New job could not load), not the other
// parts of a Drawer.
import type { ReactNode } from "react";

/** A calm line in a section; `action` stands at its end (Try again). */
export function DrawerNote({
  children,
  action,
  role,
}: {
  children: ReactNode;
  action?: ReactNode;
  /** status: loading. alert: it failed. */
  role?: "status" | "alert";
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-body-small text-text-tertiary">
      <span role={role}>{children}</span>
      {action}
    </div>
  );
}
