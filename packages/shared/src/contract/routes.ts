// Every route the API serves. Modules add a file here (jobs.ts) and spread its routes in.
import { z } from "zod";
import {
  getAdminBusiness,
  getAdminDoor,
  listAdminChanges,
  listAdminFeatures,
  listAdminPlans,
  searchAdminBusinesses,
  setBusinessFeature,
  setBusinessPlan,
  setFeatureSwitch,
  setPlan,
} from "./admin";
import { analyticsRoutes } from "./analytics";
import { customerRoutes } from "./customers";
import { dispatchRoutes } from "./dispatch";
import { dispatchPages } from "./dispatch-pages";
import { estimateRoutes } from "./estimates";
import { filePages, fileRoutes } from "./files";
import { identityRoutes } from "./identity";
import { invoiceRoutes } from "./invoices";
import { jobImportRoutes } from "./job-imports";
import { jobLinkRoutes } from "./job-links";
import { jobRoutes } from "./jobs";
import { ledgerRoutes } from "./ledger";
import { messagingRoutes } from "./messaging";
import { messagingPages } from "./messaging-pages";
import { openLinkRoutes } from "./open-links";
import { outsideTechRoutes } from "./outside-techs";
import { passedJobRoutes } from "./passed-jobs";
import { receiptRoutes } from "./receipts";
import { defineRoute } from "./route";
import { supportRoutes } from "./support";
import { teamRoutes } from "./team";

export const getHealth = defineRoute({
  id: "getHealth",
  method: "get",
  path: "/health",
  tag: "platform",
  summary: "Check the API is up (Cloud Run and the Docker smoke test call it)",
  access: "public",
  response: { status: 200, schema: z.object({ status: z.literal("ok") }) },
});

export const apiRoutes = [
  getHealth,
  ...identityRoutes,
  ...customerRoutes,
  ...jobRoutes,
  ...estimateRoutes,
  ...dispatchRoutes,
  ...ledgerRoutes,
  ...messagingRoutes,
  ...receiptRoutes,
  ...analyticsRoutes,
  ...fileRoutes,
  ...teamRoutes,
  ...outsideTechRoutes,
  ...jobImportRoutes,
  ...jobLinkRoutes,
  ...openLinkRoutes,
  ...passedJobRoutes,
  ...supportRoutes,
  ...invoiceRoutes,
  getAdminDoor,
  searchAdminBusinesses,
  getAdminBusiness,
  setBusinessPlan,
  setBusinessFeature,
  listAdminPlans,
  listAdminChanges,
  setPlan,
  listAdminFeatures,
  setFeatureSwitch,
] as const;

// Pages answer HTML, so they are not in apiRoutes or openapi.yaml (contract/page.ts, B125).
export const pageRoutes = [...messagingPages, ...filePages, ...dispatchPages] as const;
