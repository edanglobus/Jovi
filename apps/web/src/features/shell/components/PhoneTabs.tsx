// The bar at the foot of the page on a phone's window, in the new look (B950,
// design/v4/servlex-look/19-compare-phone-and-browser.webp): the main pages, More for all others, and New job.
import type { BusinessActions } from "@jovi/shared";
import { TabBar, TabBarButton, TabBarLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import { activeSection, tabSections } from "../nav";
import { PhoneMenu } from "./PhoneMenu";

export function PhoneTabs({
  pathname,
  businesses,
  onNewJob,
  onFind,
  onLogOut,
  isNewLook,
}: {
  pathname: string;
  businesses: BusinessActions;
  /** Null: the person may not add a job. */
  onNewJob: (() => void) | null;
  onFind?: (() => void) | undefined;
  onLogOut?: (() => void) | undefined;
  isNewLook: boolean;
}) {
  const active = activeSection(pathname);
  const tabs = tabSections(businesses);
  const isElsewhere = active !== null && !tabs.some(({ key }) => key === active);
  return (
    <TabBar
      label={t("nav.tabs")}
      action={onNewJob && { label: t("newJob.open"), onPress: onNewJob }}
    >
      {tabs.map(({ key, path, icon, labelKey }) => {
        const label = t(labelKey);
        return (
          <TabBarLink
            key={key}
            icon={icon}
            label={label}
            href={path}
            isActive={key === active}
            render={<AppLink href={path}>{label}</AppLink>}
          />
        );
      })}
      <PhoneMenu
        pathname={pathname}
        businesses={businesses}
        onFind={onFind}
        onLogOut={onLogOut}
        isNewLook={isNewLook}
        trigger={
          <TabBarButton
            icon="menu"
            label={t("nav.more")}
            isActive={isElsewhere}
            aria-current={isElsewhere ? "true" : undefined}
          />
        }
      />
    </TabBar>
  );
}
