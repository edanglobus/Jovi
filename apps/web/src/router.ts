// Code-based routes (no generated file). Each route lives in src/routes/ and stays thin.
// Owner section pages hang on the shell layout route; /log-in is a bare page under the root.
import { createRouter } from "@tanstack/react-router";
import { calendarRoute } from "./routes/calendar";
import { customersRoute } from "./routes/customers";
import { indexRoute } from "./routes/index";
import { insightsRoute } from "./routes/insights";
import { insightsCompareRoute } from "./routes/insights-compare";
import { insightsHistoryRoute } from "./routes/insights-history";
import { jobsRoute } from "./routes/jobs";
import { logInRoute } from "./routes/log-in";
import { moneyRoute } from "./routes/money";
import { notFoundRoute } from "./routes/not-found";
import { rootRoute } from "./routes/root";
import { settingsRoute } from "./routes/settings";
import { shellRoute } from "./routes/shell";
import { teamRoute } from "./routes/team";

export const routeTree = rootRoute.addChildren([
  shellRoute.addChildren([
    indexRoute,
    calendarRoute,
    jobsRoute,
    customersRoute,
    moneyRoute,
    insightsRoute,
    insightsCompareRoute,
    insightsHistoryRoute,
    teamRoute,
    settingsRoute,
    notFoundRoute,
  ]),
  logInRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
