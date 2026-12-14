import { createRoute } from "@tanstack/react-router";
import { NotFoundPage } from "../features/shell";
import { shellRoute } from "./shell";

// Any other URL: the 404 inside the shell. Without it TanStack shows the root's bare not found.
export const notFoundRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "$",
  component: NotFoundPage,
});
