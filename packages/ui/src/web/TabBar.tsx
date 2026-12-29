// Web TabBar (design/v4/servlex-look 19, a phone's browser): the phone app's bar, at the foot of the window, with a round
// button beside it. The page under it keeps `TAB_BAR_ROOM` free at its end.
import {
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  cloneElement,
  type ReactElement,
  type ReactNode,
} from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";

/** The bar, what is under it and some air. */
export const TAB_BAR_ROOM = "calc(92px + env(safe-area-inset-bottom, 0px))";

export type TabBarProps = {
  /** Names the `<nav>`: "Pages". */
  label: string;
  /** TabBarLinks, and a TabBarButton for what opens over the page. */
  children: ReactNode;
  /** The round button after the bar. */
  action?: { label: string; onPress: () => void } | null;
};

export function TabBar({ label, children, action }: TabBarProps) {
  return (
    <div
      className="tab-bar pointer-events-none fixed inset-x-2 z-30 flex items-center gap-3 font-sans"
      style={{ insetBlockEnd: "max(12px, env(safe-area-inset-bottom, 0px))" }}
    >
      <nav
        aria-label={label}
        className={cn(
          "pointer-events-auto box-border flex h-16 min-w-0 flex-1 items-center rounded-full border border-solid border-border-default bg-bg-surface px-1.5",
          FLOAT_SHADOW,
        )}
      >
        {children}
      </nav>
      {action ? (
        <button
          type="button"
          aria-label={action.label}
          onClick={action.onPress}
          className={cn(
            "pointer-events-auto m-0 flex size-16 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-action-primary p-0 text-text-on-action outline-none active:bg-action-primary-hover focus-visible:ring-4 focus-visible:ring-focus-ring",
            FLOAT_SHADOW,
          )}
        >
          <Icon name="plus" size={24} />
        </button>
      ) : null}
    </div>
  );
}

const look = (isActive: boolean) =>
  cn(
    "m-0 box-border flex h-13 min-w-11 flex-1 cursor-pointer flex-col items-center justify-center gap-px rounded-full border-0 p-0 font-sans text-caption font-[600] no-underline outline-none focus-visible:ring-4 focus-visible:ring-focus-ring",
    isActive ? "bg-bg-brand-selected text-text-link" : "bg-transparent text-text-secondary",
  );

type TabProps = { icon: IconName; label: string; isActive: boolean };

const Inside = ({ icon, label }: Omit<TabProps, "isActive">) => (
  <>
    <Icon name={icon} size={22} />
    <span className="max-w-full truncate">{label}</span>
  </>
);

/** `render`: the app's router link, as `NavItem`. */
export function TabBarLink({
  icon,
  label,
  isActive,
  href,
  render,
}: TabProps & { href: string; render?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>> }) {
  const props: AnchorHTMLAttributes<HTMLAnchorElement> = {
    href,
    "aria-current": isActive ? "page" : undefined,
    className: look(isActive),
    children: <Inside icon={icon} label={label} />,
  };
  return render ? cloneElement(render, props) : <a {...props} />;
}

/** Opens something over the page; also a `trigger` of NavSheet, which gives it its press. */
export function TabBarButton({
  icon,
  label,
  isActive,
  ...props
}: TabProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">) {
  return (
    <button {...props} type="button" className={look(isActive)}>
      <Inside icon={icon} label={label} />
    </button>
  );
}
