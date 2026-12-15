// Every route the API serves. Modules add a file here (jobs.ts) and spread its routes in.
import { z } from "zod";
import { analyticsRoutes } from "./analytics";
import { customerRoutes } from "./customers";
import { dispatchRoutes } from "./dispatch";
import { fileRoutes } from "./files";
import { identityRoutes } from "./identity";
import { jobRoutes } from "./jobs";
import { ledgerRoutes } from "./ledger";
import { messagingRoutes } from "./messaging";
import { defineRoute } from "./route";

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
  ...dispatchRoutes,
  ...ledgerRoutes,
  ...messagingRoutes,
  ...analyticsRoutes,
  ...fileRoutes,
] as const;
