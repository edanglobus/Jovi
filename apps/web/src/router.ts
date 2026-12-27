// Code-based routes (no generated file). Each route lives in src/routes/ and stays thin.
// Owner section pages hang on the shell layout route; /log-in, /create-account, /join, /setup and the legal pages are bare pages under the root.
import { createRouter } from "@tanstack/react-router";
import { LoadingState } from "./features/ui";
import { PageError } from "./lazy-page";
import { calendarRoute } from "./routes/calendar";
import { createAccountRoute } from "./routes/create-account";
import { customersRoute } from "./routes/customers";
import { indexRoute } from "./routes/index";
import { insightsRoute } from "./routes/insights";
import { insightsCompareRoute } from "./routes/insights-compare";
import { insightsCustomersRoute } from "./routes/insights-customers";
import { insightsHistoryRoute } from "./routes/insights-history";
import { insightsTechRoute } from "./routes/insights-tech";
import { jobEstimateRoute } from "./routes/job-estimate";
import { jobImportRoute } from "./routes/job-import";
import { jobInvoiceRoute } from "./routes/job-invoice";
import { jobsRoute } from "./routes/jobs";
import { joinRoute } from "./routes/join";
import { logInRoute } from "./routes/log-in";
import { moneyRoute } from "./routes/money";
import { moneyToSettleRoute } from "./routes/money-to-settle";
import { notFoundRoute } from "./routes/not-found";
import { privacyRoute } from "./routes/privacy";
import { rootRoute } from "./routes/root";
import { settingsRoute } from "./routes/settings";
import { settingsAccountRoute } from "./routes/settings-account";
import { settingsAppearanceRoute } from "./routes/settings-appearance";
import { settingsHelpRoute } from "./routes/settings-help";
import { settingsJobTypesRoute } from "./routes/settings-job-types";
import { setupRoute } from "./routes/setup";
import { setupBusinessRoute } from "./routes/setup-business";
import { setupImportRoute } from "./routes/setup-import";
import { setupInviteRoute } from "./routes/setup-invite";
import { setupJobTypesRoute } from "./routes/setup-job-types";
import { setupReadyRoute } from "./routes/setup-ready";
import { setupTechsRoute } from "./routes/setup-techs";
import { shellRoute } from "./routes/shell";
import { teamRoute } from "./routes/team";
import { termsRoute } from "./routes/terms";

export const routeTree = rootRoute.addChildren([
  shellRoute.addChildren([
    indexRoute,
    calendarRoute,
    jobsRoute,
    jobEstimateRoute,
    jobInvoiceRoute,
    jobImportRoute,
    customersRoute,
    moneyRoute,
    moneyToSettleRoute,
    insightsRoute,
    insightsCompareRoute,
    insightsCustomersRoute,
    insightsHistoryRoute,
    insightsTechRoute,
    teamRoute,
    settingsRoute,
    settingsAccountRoute,
    settingsAppearanceRoute,
    settingsHelpRoute,
    settingsJobTypesRoute,
    notFoundRoute,
  ]),
  logInRoute,
  createAccountRoute,
  joinRoute,
  termsRoute,
  privacyRoute,
  setupRoute,
  setupBusinessRoute,
  setupJobTypesRoute,
  setupTechsRoute,
  setupInviteRoute,
  setupImportRoute,
  setupReadyRoute,
]);

export const router = createRouter({
  routeTree,
  // A link's section loads on hover, focus or touch (B484). Routes have no loader: no data is asked.
  defaultPreload: "intent",
  // The page before stays this long, then the loading look; the new page shows as soon as it is there.
  defaultPendingMs: 200,
  defaultPendingMinMs: 0,
  defaultPendingComponent: LoadingState,
  defaultErrorComponent: PageError,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
