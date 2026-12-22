import type { BusinessActions } from "@jovi/shared";
import { Button, Logo, NavItem, Sidebar, SidebarCard } from "@jovi/ui/web";
import type { AnchorHTMLAttributes } from "react";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import { useBusinessCard, useUserFooter } from "../hooks/use-sidebar-people";
import { activeSection, NAV_SECTIONS, type NavSection, visibleSections } from "../nav";

// Items move through the router where the shell gives one (AppLink), else a plain link.
const NavLink = ({ href = "", children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
  <AppLink href={href} {...rest}>
    {children}
  </AppLink>
);

/**
 * The owner web's sidebar (design v4 303:1709): logo and the collapse button, the business card,
 * the sections, then Settings and the user at the bottom. Collapsed shows icons only.
 */
export function WebSidebar({
  pathname,
  businesses,
  collapsed,
  onToggle,
  sections = NAV_SECTIONS,
}: {
  pathname: string;
  businesses: BusinessActions;
  collapsed: boolean;
  onToggle: () => void;
  sections?: readonly NavSection[];
}) {
  const active = activeSection(pathname, sections);
  const shown = visibleSections(businesses, sections);
  const business = useBusinessCard(businesses);
  const user = useUserFooter();
  const item = (section: NavSection) => (
    <NavItem
      key={section.key}
      label={t(section.labelKey)}
      icon={section.icon}
      href={section.path}
      active={section.key === active}
      collapsed={collapsed}
      render={<NavLink />}
    />
  );
  return (
    <Sidebar
      label={t("nav.label")}
      collapsed={collapsed}
      top={
        <>
          <ShellTop collapsed={collapsed} onToggle={onToggle} />
          {business ? (
            <SidebarCard
              name={business.name}
              detail={business.owner ? t("shell.owner") : undefined}
              collapsed={collapsed}
              bordered
            />
          ) : null}
        </>
      }
      bottom={
        <>
          {shown.filter((section) => section.place === "bottom").map(item)}
          {user ? (
            <SidebarCard name={user.name} detail={user.detail} collapsed={collapsed} />
          ) : null}
        </>
      }
    >
      {shown.filter((section) => section.place !== "bottom").map(item)}
    </Sidebar>
  );
}

/** The logo and the collapse button by it (icon only); collapsed, the button sits under it. */
function ShellTop({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const toggle = (
    <Button
      variant="tertiary"
      size="sm"
      icon={collapsed ? "chevron-forward" : "chevron-back"}
      aria-expanded={!collapsed}
      aria-label={t(collapsed ? "nav.expand" : "nav.collapse")}
      onClick={onToggle}
    />
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: collapsed ? "column" : "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-sm)",
      }}
    >
      <Logo label={t("shell.logo")} collapsed={collapsed} />
      {toggle}
    </div>
  );
}
