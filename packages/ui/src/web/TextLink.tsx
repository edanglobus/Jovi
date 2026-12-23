// Web TextLink (design v4 login): blue words in a line. With `href` a link, else a small button.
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

type Common = {
  children: ReactNode;
  className?: string;
  /** Its place when it stands alone in a form. */
  align?: "start" | "center";
  /** Icon before the words ("chevron-back" for the way back). */
  icon?: IconName;
};
export type TextLinkProps = Common &
  (
    | (AnchorHTMLAttributes<HTMLAnchorElement> & {
        href: string;
        /** The app's router link element; it gets the same href, classes and words. Default `<a>`. */
        render?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
      })
    | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { href?: undefined })
  );

const LOOK =
  "m-0 cursor-pointer rounded-badge border-0 bg-transparent p-0 font-sans text-label font-[500] text-text-link no-underline outline-none hover:underline focus-visible:ring-4 focus-visible:ring-focus-ring disabled:cursor-default disabled:opacity-45";

export function TextLink({ className, align, icon, children, ...props }: TextLinkProps) {
  const look = cn(
    LOOK,
    icon && "inline-flex items-center gap-1",
    align === "start" && "self-start",
    align === "center" && "self-center",
    className,
  );
  const words = icon ? (
    <>
      <Icon name={icon} size={16} />
      {children}
    </>
  ) : (
    children
  );
  if (props.href === undefined) {
    return (
      <button {...props} type="button" className={look}>
        {words}
      </button>
    );
  }
  const { render, ...rest } = props;
  const link = { ...rest, className: look, children: words };
  return render ? cloneElement(render, link) : <a {...link} />;
}
