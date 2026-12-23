import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const settingsJobTypesRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings/job-types",
  component: lazyPage(() => import("./pages/settings-job-types"), "JobTypesPage"),
});
