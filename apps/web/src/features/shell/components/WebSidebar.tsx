import type { BusinessActions } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import {
  AppLink,
  buttonStyle,
  firstBusinessWith,
  Icon,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_WIDTH,
  text,
} from "../../ui";
import { activeSection, NAV_SECTIONS, type NavSection, visibleSections } from "../nav";

const itemStyle = (active: boolean, collapsed: boolean): CSSProperties => ({
  ...text("body"),
  display: "flex",
  alignItems: "center",
  justifyContent: collapsed ? "center" : "flex-start",
  gap: "var(--space-md)",
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-sm)",
  textDecoration: "none",
  background: active ? "var(--color-accent-soft)" : "transparent",
  color: active ? "var(--color-accent)" : "var(--color-ink)",
});

/**
 * Figma WebSidebar: the sections in groups; collapsed shows icons only. New job (B156, design
 * web new-job) sits on top when `onNewJob` is given and a business gives `job.create`.
 */
export function WebSidebar({
  pathname,
  businesses,
  collapsed,
  onToggle,
  onNewJob,
  sections = NAV_SECTIONS,
}: {
  pathname: string;
  businesses: BusinessActions;
  collapsed: boolean;
  onToggle: () => void;
  onNewJob?: () => void;
  sections?: readonly NavSection[];
}) {
  const active = activeSection(pathname, sections);
  const shown = visibleSections(businesses, sections);
  const canCreate =
    onNewJob !== undefined && firstBusinessWith(businesses, ["job.create"]) !== null;
  return (
    <nav
      aria-label={t("nav.label")}
      style={{
        position: "sticky",
        insetBlockStart: 0,
        blockSize: "100vh",
        boxSizing: "border-box",
        inlineSize: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-xs)",
        padding: "var(--space-lg) var(--space-md)",
        background: "var(--color-surface)",
        borderInlineEnd: "1px solid var(--color-separator)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "flex-end",
          marginBlockEnd: "var(--space-lg)",
        }}
      >
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? "nav.expand" : "nav.collapse")}
          onClick={onToggle}
          style={{
            display: "flex",
            padding: "var(--space-xs)",
            border: "none",
            borderRadius: "var(--radius-sm)",
            background: "transparent",
            color: "var(--color-ink-muted)",
            cursor: "pointer",
          }}
        >
          <Icon name={collapsed ? "chevron-right" : "chevron-left"} flip />
        </button>
      </div>
      {canCreate ? (
        <button
          type="button"
          onClick={onNewJob}
          aria-label={collapsed ? t("newJob.open") : undefined}
          title={collapsed ? t("newJob.open") : undefined}
          style={{
            ...buttonStyle("ghost"),
            justifyContent: "center",
            marginBlockEnd: "var(--space-md)",
            ...(collapsed ? { paddingInline: "var(--space-xs)" } : {}),
          }}
        >
          {collapsed ? t("newJob.open.short") : t("newJob.open")}
        </button>
      ) : null}
      {shown.map((section, index) => {
        const label = t(section.labelKey);
        const newGroup = index > 0 && shown[index - 1]?.group !== section.group;
        return (
          <div
            key={section.key}
            style={
              newGroup
                ? {
                    marginBlockStart: "var(--space-sm)",
                    paddingBlockStart: "var(--space-sm)",
                    borderBlockStart: "1px solid var(--color-separator)",
                  }
                : undefined
            }
          >
            <AppLink
              href={section.path}
              aria-current={section.key === active ? "page" : undefined}
              aria-label={collapsed ? label : undefined}
              title={collapsed ? label : undefined}
              style={itemStyle(section.key === active, collapsed)}
            >
              <Icon name={section.icon} />
              {collapsed ? null : label}
            </AppLink>
          </div>
        );
      })}
    </nav>
  );
}
