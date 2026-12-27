import { createRoute } from "@tanstack/react-router";
import { IMPORT_JOBS_PATH, importSearch } from "../features/imports";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

// Import past jobs (B856): an owner's page, opened from Jobs and from setup.
export const jobImportRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: IMPORT_JOBS_PATH,
  validateSearch: importSearch,
  component: lazyPage(() => import("./pages/job-import"), "ImportPage"),
});
