// Web ButtonLink (design v4 web-today): the Button's look on a link, for a place to go or a `tel:`.
import { type AnchorHTMLAttributes, cloneElement, type ReactElement, type ReactNode } from "react";
import type { IconName } from "../icons/names";
import { type ButtonSize, type ButtonVariant, buttonClasses, buttonIcon } from "./Button";

export type ButtonLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  /** Same looks as Button. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
  children: ReactNode;
  /** The app's router link element; it gets the same href, classes and words. Default `<a>`. */
  render?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  icon,
  className,
  children,
  render,
  ...rest
}: ButtonLinkProps) {
  const props: AnchorHTMLAttributes<HTMLAnchorElement> = {
    ...rest,
    className: buttonClasses(variant, size, `no-underline ${className ?? ""}`),
    children: (
      <>
        {buttonIcon(icon, size)}
        {children}
      </>
    ),
  };
  return render ? cloneElement(render, props) : <a {...props} />;
}
