import type { BusinessActions } from "@jovi/shared";
import { type ReactNode, useState } from "react";
import { CONTENT_MAX_WIDTH } from "../../ui";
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
      />
      <main style={{ flex: 1, minInlineSize: 0, padding: "var(--space-xl)" }}>
        <div style={{ maxInlineSize: CONTENT_MAX_WIDTH, marginInline: "auto" }}>{children}</div>
      </main>
    </div>
  );
}
