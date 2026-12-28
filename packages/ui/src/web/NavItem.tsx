// Web NavItem (Figma 287:36): a sidebar link, 36 high, icon 20 + label, selected on bg/selected.
import { type AnchorHTMLAttributes, cloneElement, type ReactElement } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { Tooltip } from "./Tooltip";

export type NavItemProps = {
  label: string;
  icon: IconName;
  href: string;
  /** The page shown is this item's: marked for screen readers too. */
  active?: boolean;
  /** Icon only; the label still names the link and shows as a tooltip. */
  collapsed?: boolean;
  /** The app's router link element; it gets the same href, classes and aria. Default `<a>`. */
  render?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
};

export function NavItem({
  label,
  icon,
  href,
  active = false,
  collapsed = false,
  render,
}: NavItemProps) {
  const props: AnchorHTMLAttributes<HTMLAnchorElement> = {
    href,
    "aria-current": active ? "page" : undefined,
    "aria-label": collapsed ? label : undefined,
    className: cn(
      "m-0 box-border flex h-9 items-center gap-3 rounded-control px-2.5 font-sans text-body-small font-[500] no-underline outline-none",
      "transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-focus-ring motion-reduce:transition-none",
      collapsed && "justify-center px-0",
      active ? "bg-bg-selected text-text-primary" : "text-text-secondary hover:bg-bg-hover",
    ),
    children: (
      <>
        <Icon name={icon} />
        {collapsed ? null : <span className="truncate">{label}</span>}
      </>
    ),
  };
  const link = render ? cloneElement(render, props) : <a {...props} />;
  if (!collapsed) return link;
  return (
    <Tooltip words={label} side="right" delay={0}>
      {link}
    </Tooltip>
  );
}
