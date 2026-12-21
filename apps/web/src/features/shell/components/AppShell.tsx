import type { BusinessActions } from "@jovi/shared";
import { type ReactNode, useCallback, useState } from "react";
import { NewJobDrawer } from "../../new-job";
import { NotificationsBell } from "../../notifications";
import { CONTENT_MAX_WIDTH, NewJobOpener } from "../../ui";
import { toggleCollapsed } from "../nav";
import { WebSidebar } from "./WebSidebar";

/** The frame of every owner page (ADR 0016): sidebar and the content area. */
export function AppShell({
  pathname,
  businesses,
  children,
}: {
  pathname: string;
  businesses: BusinessActions;
  children: ReactNode;
}) {
  // Open on load, kept in memory only (spec: no design for a saved choice).
  const [collapsed, setCollapsed] = useState(false);
  // Mounted only while open: its draft lives in the tab, not here.
  const [newJobOpen, setNewJobOpen] = useState(false);
  const openNewJob = useCallback(() => setNewJobOpen(true), []);
  return (
    <div
      style={{
        display: "flex",
        minBlockSize: "100vh",
        background: "var(--color-background)",
        color: "var(--color-ink)",
        fontFamily: "var(--font-family)",
      }}
    >
      <WebSidebar
        pathname={pathname}
        businesses={businesses}
        collapsed={collapsed}
        onToggle={() => setCollapsed(toggleCollapsed)}
        onNewJob={openNewJob}
      />
      <main style={{ flex: 1, minInlineSize: 0, padding: "var(--space-xl)" }}>
        <div style={{ maxInlineSize: CONTENT_MAX_WIDTH, marginInline: "auto" }}>
          {/* The toolbar at the content's top end: the bell (design 161:8593). */}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginBlockEnd: "var(--space-md)",
            }}
          >
            <NotificationsBell />
          </div>
          <NewJobOpener value={openNewJob}>{children}</NewJobOpener>
        </div>
      </main>
      {newJobOpen ? (
        <NewJobDrawer businesses={businesses} onClose={() => setNewJobOpen(false)} />
      ) : null}
    </div>
  );
}
