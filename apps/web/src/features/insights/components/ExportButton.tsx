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
  onPress,
}: {
  on: boolean;
  exporting: boolean;
  building?: boolean;
  onPress: () => void;
}) {
  return (
    <Button variant="secondary" icon="download" disabled={!on} onClick={onPress}>
      {exporting
        ? t("insights.exporting")
        : building
          ? t("insights.buildingFile")
          : t("insights.export")}
    </Button>
  );
}
