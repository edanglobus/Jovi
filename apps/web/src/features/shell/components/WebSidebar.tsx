import type { BusinessActions } from "@jovi/shared";
import { Button, Menu, NavButton, NavItem, Sidebar, SidebarCard } from "@jovi/ui/web";
import type { AnchorHTMLAttributes } from "react";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { findKeys } from "../../find";
import { AppLink } from "../../ui";
import { useBusinessCard, useUserFooter } from "../hooks/use-sidebar-people";
import {
  activeSection,
  groupedSections,
  NAV_SECTIONS,
  type NavSection,
  visibleSections,
} from "../nav";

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
  inSheet = false,
  onItemPicked,
  onFind,
  onLogOut,
  sections = NAV_SECTIONS,
  isNewLook = false,
}: {
  pathname: string;
  businesses: BusinessActions;
  collapsed: boolean;
  onToggle: () => void;
  /** In the phone's sheet (B415): the button closes the menu, it does not collapse it. */
  inSheet?: boolean;
  onItemPicked?: () => void;
  /** The new look's Find (B911); without it there is none. */
  onFind?: (() => void) | undefined;
  /** Without it the account menu is left out. */
  onLogOut?: () => void;
  sections?: readonly NavSection[];
  /** The pages in groups with a gap between them. */
  isNewLook?: boolean;
}) {
  const active = activeSection(pathname, sections);
  const shown = visibleSections(businesses, sections);
  const business = useBusinessCard(businesses);
  const item = (section: NavSection) => (
    <NavItem
      key={section.key}
      label={t(section.labelKey)}
      icon={section.icon}
      href={section.path}
      active={section.key === active}
      collapsed={collapsed}
      render={<NavLink onClick={onItemPicked} />}
    />
  );
  return (
    <Sidebar
      label={t("nav.label")}
      collapsed={collapsed}
      top={
        <>
          <ShellTop collapsed={collapsed} onToggle={onToggle} inSheet={inSheet} />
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
          <UserFooter collapsed={collapsed} onLogOut={onLogOut} />
        </>
      }
    >
      {onFind ? (
        <div style={{ marginBlockEnd: "var(--space-sm)" }}>
          <NavButton
            label={t("find.title")}
            icon="search"
            {...findKeys()}
            collapsed={collapsed}
            onClick={() => {
              onItemPicked?.();
              onFind();
            }}
          />
        </div>
      ) : null}
      {isNewLook
        ? groupedSections(shown).map((group, index) => (
            <div
              key={group[0]?.key}
              style={{
                display: "grid",
                gap: "2px",
                ...(index > 0 && { marginBlockStart: "var(--space-md)" }),
              }}
            >
              {group.map(item)}
            </div>
          ))
        : shown.filter((section) => section.place !== "bottom").map(item)}
    </Sidebar>
  );
}

/**
 * The person and their account menu (B393). The menu keeps its place in the tree whether the
 * person shows or not, so a login that lands late never closes it.
 */
function UserFooter({ collapsed, onLogOut }: { collapsed: boolean; onLogOut?: () => void }) {
  const user = useUserFooter();
  if (!user && !onLogOut) return null;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: collapsed ? "column" : "row",
        alignItems: "center",
        justifyContent: collapsed ? "center" : "flex-end",
        gap: "var(--space-sm)",
      }}
    >
      {user ? (
        <div style={{ flex: collapsed ? "none" : 1, minInlineSize: 0 }}>
          <SidebarCard name={user.name} detail={user.detail} collapsed={collapsed} />
        </div>
      ) : null}
      {onLogOut ? (
        <Menu
          label={t("nav.account")}
          items={[{ label: t("usePhoneApp.logOut"), onSelect: onLogOut }]}
        />
      ) : null}
    </div>
  );
}

/** The logo and the collapse button by it (icon only); collapsed, the button sits under it. */
function ShellTop({
  collapsed,
  onToggle,
  inSheet,
}: {
  collapsed: boolean;
  onToggle: () => void;
  inSheet: boolean;
}) {
  const toggle = inSheet ? (
    <Button
      variant="tertiary"
      size="sm"
      icon="x"
      aria-label={t("nav.closeMenu")}
      onClick={onToggle}
    />
  ) : (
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
      <AppLogo collapsed={collapsed} />
      {toggle}
    </div>
  );
}
