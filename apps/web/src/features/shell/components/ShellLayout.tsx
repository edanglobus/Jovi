import { Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { useIsNewLook } from "../../appearance";
import { useBusinesses, useLogOut } from "../../auth";
import { LinkProvider, Messages, RouterLink } from "../../ui";
import { menuPath } from "../nav";
import { AppShell } from "./AppShell";

/** The shell layout route's page: reads the menu path and businesses, renders the child page. */
export function ShellLayout() {
  const pathname = useRouterState({
    select: (state) => menuPath(state.location.pathname, state.location.search),
  });
  const businesses = useBusinesses();
  const account = useLogOut();
  const isNewLook = useIsNewLook();
  const { history } = useRouter();
  return (
    <LinkProvider value={RouterLink}>
      <Messages>
        <AppShell
          pathname={pathname}
          businesses={businesses}
          account={account}
          isNewLook={isNewLook}
          onGo={(href) => history.push(href)}
        >
          <Outlet />
        </AppShell>
      </Messages>
    </LinkProvider>
  );
}
