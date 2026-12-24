import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { AppLink, PageHeader } from "../../ui";
import { type SettingsTabKey, visibleTabs } from "../settings-tabs";
import "../settings-tabs.css";

/** Title of every Settings page and its tabs; the picked one is marked for screen readers too. */
export function SettingsHeader({ picked }: { picked: SettingsTabKey }) {
  const tabs = visibleTabs(useBusinesses());
  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <nav className="settings-tabs" aria-label={t("settings.title")}>
        {tabs.map(({ key, path, labelKey }) => (
          <AppLink key={key} href={path} aria-current={key === picked ? "page" : undefined}>
            {t(labelKey)}
          </AppLink>
        ))}
      </nav>
    </>
  );
}
