import { useEffect, useRef } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { AppLink, PageHeader } from "../../ui";
import { type SettingsTabKey, visibleTabs } from "../settings-tabs";
import "../settings-tabs.css";

/** Title of every Settings page and its tabs; the picked one is marked for screen readers too. */
export function SettingsHeader({ picked }: { picked: SettingsTabKey }) {
  const tabs = visibleTabs(useBusinesses());
  const nav = useRef<HTMLElement>(null);
  // On a phone the tabs are one line that moves sideways.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the picked tab changed
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (tab && nav.current) nav.current.scrollLeft = tab.offsetLeft - nav.current.offsetLeft - 24;
  }, [picked]);
  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <nav ref={nav} className="settings-tabs" aria-label={t("settings.title")}>
        {tabs.map(({ key, path, labelKey }) => (
          <AppLink key={key} href={path} aria-current={key === picked ? "page" : undefined}>
            {t(labelKey)}
          </AppLink>
        ))}
      </nav>
    </>
  );
}
