import { useEffect } from "react";
import { t } from "../../../i18n";
import { activeSection, NAV_SECTIONS } from "../nav";

/** "Jobs · Servlex" in the browser tab, so two open tabs can be told apart; the name alone after. */
export function useTabTitle(pathname: string): void {
  const active = activeSection(pathname);
  const section = NAV_SECTIONS.find((one) => one.key === active);
  const title = section
    ? t("shell.tabTitle", { page: t(section.labelKey), app: t("shell.logo") })
    : t("shell.logo");
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = t("shell.logo");
    };
  }, [title]);
}
