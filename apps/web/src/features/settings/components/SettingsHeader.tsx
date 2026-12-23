import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { AppLink, PageHeader, text } from "../../ui";
import { type SettingsTabKey, visibleTabs } from "../settings-tabs";

const tab = (isPicked: boolean): CSSProperties => ({
  ...text("subhead"),
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-sm)",
  textDecoration: "none",
  whiteSpace: "nowrap",
  background: isPicked ? "var(--color-bg-selected)" : "transparent",
  color: isPicked ? "var(--color-text-primary)" : "var(--color-text-secondary)",
  fontWeight: isPicked ? 600 : 500,
});

/** Title of every Settings page and its tabs; the picked one is marked for screen readers too. */
export function SettingsHeader({ picked }: { picked: SettingsTabKey }) {
  const tabs = visibleTabs(useBusinesses());
  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <nav
        aria-label={t("settings.title")}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "var(--space-xs)",
          marginBlockEnd: "var(--space-xl)",
        }}
      >
        {tabs.map(({ key, path, labelKey }) => (
          <AppLink
            key={key}
            href={path}
            aria-current={key === picked ? "page" : undefined}
            style={tab(key === picked)}
          >
            {t(labelKey)}
          </AppLink>
        ))}
      </nav>
    </>
  );
}
