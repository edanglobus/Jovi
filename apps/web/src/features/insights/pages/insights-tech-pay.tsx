// This month's payroll card below the breakdowns (B235, design 07 Monthly technician payroll):
// shown only while the page shows a month. Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
import { useUserId } from "../../auth";
import { TechPayCard } from "../components/TechPayCard";
import type { TechPayProps } from "../hooks/use-tech-pay";
import { techPayRows, techPayTotal } from "../tech-pay";

const nothing = () => undefined;

/** Below the breakdowns: the month's payroll card (B235); nothing while the page has no month. */
export function TechPayCards({
  month,
  techPay,
  techPayView = "none",
  showTechPayExport = false,
  canExportTechPay = false,
  techPayExporting = false,
  techPayBanner = null,
  onRetryTechPay = nothing,
  onExportTechPay = nothing,
  onRetryTechPayExport = nothing,
}: TechPayProps & { month: string }) {
  const me = useUserId();
  if (techPayView === "none") return null;
  return (
    <TechPayCard
      month={techPay?.month ?? month}
      view={techPayView === "ready" && !techPay ? "loading" : techPayView}
      rows={techPay ? techPayRows(techPay, me) : []}
      total={techPay ? techPayTotal(techPay) : null}
      showExport={showTechPayExport}
      canExport={canExportTechPay}
      exporting={techPayExporting}
      banner={techPayBanner}
      onRetry={onRetryTechPay}
      onExport={onExportTechPay}
      onRetryExport={onRetryTechPayExport}
    />
  );
}
