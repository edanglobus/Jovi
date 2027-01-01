// What Menu and ContextMenu share: the float and its items.
import { Menu as Base } from "@base-ui/react/menu";
import { Fragment } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW } from "./layer";

export type MenuItem = {
  /** When two can have the same label. */
  id?: string;
  label: string;
  /** With `href` too: what else a press does. */
  onSelect?: () => void;
  /** A place on the web: a real link that opens in a new tab. */
  href?: string;
  icon?: IconName;
  /** Red text: the action removes or cancels something. */
  destructive?: boolean;
  disabled?: boolean;
  /** One choice of a set: read as picked or not, with a check when true. */
  checked?: boolean;
  /** A line over it: it stands apart from the others. */
  isApart?: boolean;
};

export const POPUP = cn(
  "m-0 box-border max-h-(--available-height) min-w-[180px] origin-[var(--transform-origin)] rounded-card border border-border-default bg-bg-surface overflow-y-auto p-1 font-sans outline-none",
  "transition-[opacity,scale] duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none",
  FLOAT_SHADOW,
);

const ITEM =
  "flex h-9 cursor-pointer select-none items-center gap-2 rounded-control px-3 text-body-small text-text-primary no-underline outline-none data-highlighted:bg-bg-selected data-disabled:cursor-default data-disabled:opacity-50";

const Words = ({ icon, label, checked }: MenuItem) => (
  <>
    {icon ? <Icon name={icon} size={16} /> : null}
    {label}
    {checked ? (
      <span className="ms-auto flex">
        <Icon name="check" size={16} />
      </span>
    ) : null}
  </>
);

export const MenuItems = ({
  items,
  onPick,
}: {
  items: readonly MenuItem[];
  onPick: (item: MenuItem) => void;
}) =>
  items.map((item) => (
    <Fragment key={item.id ?? item.label}>
      {item.isApart ? <Base.Separator className="mx-3 my-1 h-px bg-border-default" /> : null}
      {item.href ? (
        <Base.LinkItem
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          closeOnClick
          onClick={() => onPick(item)}
          className={ITEM}
        >
          <Words {...item} />
        </Base.LinkItem>
      ) : (
        <Base.Item
          disabled={item.disabled}
          onClick={() => onPick(item)}
          {...(item.checked !== undefined && {
            role: "menuitemradio",
            "aria-checked": item.checked,
          })}
          className={cn(ITEM, item.destructive && "text-status-danger")}
        >
          <Words {...item} />
        </Base.Item>
      )}
    </Fragment>
  ));
