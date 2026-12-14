import { createRoute } from "@tanstack/react-router";
import { NotFoundPage, ShellLayout } from "../features/shell";
import { rootRoute } from "./root";

// Pathless layout: every owner section page hangs on the sidebar shell. /log-in stays outside.
export const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "shell",
  component: ShellLayout,
  notFoundComponent: NotFoundPage,
});
