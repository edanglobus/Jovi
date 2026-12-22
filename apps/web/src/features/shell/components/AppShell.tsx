import type { BusinessActions } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import { type ReactNode, useCallback, useState } from "react";
import { t } from "../../../i18n";
import { NewJobDrawer } from "../../new-job";
import { NotificationsBell } from "../../notifications";
import { CONTENT_MAX_WIDTH, firstBusinessWith, NewJobOpener } from "../../ui";
import { toggleCollapsed } from "../nav";
import { WebSidebar } from "./WebSidebar";

/** The frame of every owner page (ADR 0016, v4 B344): sidebar, toolbar and the content area. */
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
  const canCreate = firstBusinessWith(businesses, ["job.create"]) !== null;
  return (
    <div
      style={{
        display: "flex",
        minBlockSize: "100vh",
        background: "var(--color-bg-page)",
        color: "var(--color-ink)",
        fontFamily: "var(--font-family)",
      }}
    >
      <WebSidebar
        pathname={pathname}
        businesses={businesses}
        collapsed={collapsed}
        onToggle={() => setCollapsed(toggleCollapsed)}
      />
      <main style={{ flex: 1, minInlineSize: 0, padding: "var(--space-xl)" }}>
        <div style={{ maxInlineSize: CONTENT_MAX_WIDTH, marginInline: "auto" }}>
          {/* The toolbar at the content's top end: New job and the bell (design 303:1709). */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "var(--space-sm)",
              marginBlockEnd: "var(--space-md)",
            }}
          >
            {canCreate ? (
              <Button size="sm" icon="plus" onClick={openNewJob}>
                {t("newJob.open")}
              </Button>
            ) : null}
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
