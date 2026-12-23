import { LEGAL_PAGES } from "@jovi/shared";
import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// B325: bare, and open to anyone.
export const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: LEGAL_PAGES.terms,
  component: lazyPage(() => import("./pages/terms"), "TermsPage"),
});
