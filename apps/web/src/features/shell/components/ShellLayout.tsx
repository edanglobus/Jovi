import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useBusinesses, useLogOut } from "../../auth";
import { type LinkComponent, LinkProvider } from "../../ui";
import { AppShell } from "./AppShell";

// Sidebar links move through the router, not a full page load.
const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;

/** The shell layout route's page: reads the path and businesses, renders the child page. */
export function ShellLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const businesses = useBusinesses();
  const account = useLogOut();
  return (
    <LinkProvider value={RouterLink}>
      <AppShell pathname={pathname} businesses={businesses} account={account}>
        <Outlet />
      </AppShell>
    </LinkProvider>
  );
}
