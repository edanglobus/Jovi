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

const lookOf = (active: boolean, collapsed: boolean) =>
  cn(
    "m-0 box-border flex h-9 items-center gap-3 rounded-control px-2.5 font-sans text-body-small font-[500] no-underline outline-none",
    "transition-colors duration-150 focus-visible:ring-4 focus-visible:ring-focus-ring motion-reduce:transition-none",
    collapsed && "justify-center px-0",
    active
      ? "bg-bg-selected text-text-primary look:text-text-link"
      : "text-text-secondary hover:bg-bg-hover",
  );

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
    className: lookOf(active, collapsed),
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

/** A line of the sidebar that opens something over the page, as Find. `keys` do the same: "⌘K". */
export function NavButton({
  label,
  icon,
  keys,
  keyShortcuts,
  collapsed = false,
  onClick,
}: Pick<NavItemProps, "label" | "icon" | "collapsed"> & {
  keys: string;
  /** For screen readers, as `aria-keyshortcuts`: "Meta+K". */
  keyShortcuts: string;
  onClick: () => void;
}) {
  const button = (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={keyShortcuts}
      onClick={onClick}
      className={cn(lookOf(false, collapsed), "w-full cursor-pointer border-0 bg-transparent")}
    >
      <Icon name={icon} />
      {collapsed ? null : (
        <>
          <span className="truncate">{label}</span>
          <span className="ms-auto text-caption font-[400] text-text-tertiary max-[600px]:hidden">
            {keys}
          </span>
        </>
      )}
    </button>
  );
  if (!collapsed) return button;
  return (
    <Tooltip words={label} more={keys} side="right" delay={0}>
      {button}
    </Tooltip>
  );
}
