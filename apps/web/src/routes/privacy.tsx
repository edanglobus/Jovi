import { LEGAL_PAGES } from "@jovi/shared";
import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// B325: bare, and open to anyone.
export const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: LEGAL_PAGES.privacy,
  component: lazyPage(() => import("./pages/privacy"), "PrivacyPage"),
});
