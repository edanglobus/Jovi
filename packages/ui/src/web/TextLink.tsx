// Web TextLink (design v4 login): blue words in a line. With `href` a link, else a small button.
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

type Common = {
  children: ReactNode;
  className?: string;
  /** Its place when it stands alone in a form. */
  align?: "start" | "center";
};
export type TextLinkProps = Common &
  (
    | (AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })
    | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { href?: undefined })
  );

const LOOK =
  "m-0 cursor-pointer rounded-badge border-0 bg-transparent p-0 font-sans text-label font-[500] text-text-link no-underline outline-none hover:underline focus-visible:ring-4 focus-visible:ring-focus-ring disabled:cursor-default disabled:opacity-45";

export function TextLink({ className, align, ...props }: TextLinkProps) {
  const look = cn(
    LOOK,
    align === "start" && "self-start",
    align === "center" && "self-center",
    className,
  );
  return props.href === undefined ? (
    <button {...props} type="button" className={look} />
  ) : (
    <a {...props} className={look} />
  );
}
