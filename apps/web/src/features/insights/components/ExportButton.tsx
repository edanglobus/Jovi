import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";

/**
 * Export to Excel; "Exporting…" and off while it runs, "Building file…" while a queued one builds
 * (B303), off offline (07 Offline).
 */
export function ExportButton({
  on,
  exporting,
  building = false,
  short = false,
  onPress,
}: {
  on: boolean;
  exporting: boolean;
  building?: boolean;
  /** Reads "Export" beside other header buttons (design v4 insights); its name stays whole. */
  short?: boolean;
  onPress: () => void;
}) {
  const label = exporting ? t("insights.exporting") : building ? t("insights.buildingFile") : null;
  return (
    <Button
      variant="secondary"
      icon="download"
      disabled={!on}
      onClick={onPress}
      {...(short && label === null && { "aria-label": t("insights.export") })}
    >
      {label ?? t(short ? "insights.exportShort" : "insights.export")}
    </Button>
  );
}
