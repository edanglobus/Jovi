import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const jobInvoiceRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs/$jobId/invoice",
  component: lazyPage(() => import("./pages/job-invoice"), "InvoicePage"),
});
