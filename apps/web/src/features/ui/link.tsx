import { Link } from "@tanstack/react-router";
import { type AnchorHTMLAttributes, createContext, type ReactNode, useContext } from "react";

// A link that works with or without the router: a plain <a href> by default (tests,
// renderToString), the router's link where the shell gives one, so navigation stays in the app.
export type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  children: ReactNode;
};
export type LinkComponent = (props: LinkProps) => ReactNode;

const PlainLink: LinkComponent = ({ href, children, ...rest }) => (
  <a href={href} {...rest}>
    {children}
  </a>
);

/**
 * Moves through the router, not a full page load. `exact`: else the router marks a link to
 * `/settings` as the current page on every page under it.
 */
export const RouterLink: LinkComponent = ({ href, ...rest }) => (
  <Link to={href} activeOptions={{ exact: true }} {...rest} />
);

const LinkContext = createContext<LinkComponent>(PlainLink);

export const LinkProvider = LinkContext.Provider;

export function AppLink(props: LinkProps) {
  const Link = useContext(LinkContext);
  return <Link {...props} />;
}
