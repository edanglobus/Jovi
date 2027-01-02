import { createRootRoute, Outlet } from "@tanstack/react-router";
import { type ComponentType, Suspense } from "react";
import { useClockChoice, useLookOnPage } from "../features/appearance";
import { AuthGate, useIsLightPage } from "../features/auth";
import { useNewLookOnPage } from "../features/new-look";
import { LoadingState } from "../features/ui";
import { lazyPage } from "../lazy-page";

// Setup is a file of its own (B322): most visits never need it. A file that is gone shows the
// router's error view.
const SetUpPage = lazyPage(() => import("./pages/setup"), "SetUpPage") as ComponentType;

function Root() {
  useLookOnPage(useIsLightPage());
  // Before any page is drawn, so its first times are in the saved clock.
  useClockChoice();
  useNewLookOnPage();
  return (
    <AuthGate
      setUp={
        <Suspense fallback={<LoadingState />}>
          <SetUpPage />
        </Suspense>
      }
    >
      <Outlet />
    </AuthGate>
  );
}

export const rootRoute = createRootRoute({ component: Root });
