// Module: analytics. Monthly totals, insights, export. Listens only, publishes nothing.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createMonthlyGoalRepo, createMonthNumbersRepo } from "./adapters/db/month.repo";
import { mountInsightsRoutes } from "./adapters/http/insights.routes";
import { getMonthInsights } from "./application/get-month-insights";
import { setMonthlyGoal } from "./application/set-monthly-goal";

export { mountInsightsRoutes };

export function createAnalyticsModule(deps: { db: Db }) {
  return {
    getMonthInsights: getMonthInsights({ months: createMonthNumbersRepo(deps.db) }),
    setMonthlyGoal: setMonthlyGoal({ goals: createMonthlyGoalRepo(deps.db) }),
  };
}
