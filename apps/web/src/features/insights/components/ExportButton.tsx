import { t } from "../../../i18n";
import { buttonStyle, Icon } from "../../ui";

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
    <button
      type="button"
      disabled={!on}
      onClick={onPress}
      style={{ ...buttonStyle("accent"), ...(on ? {} : { opacity: 0.5, cursor: "default" }) }}
    >
      <Icon name="download" size={16} />
      {exporting
        ? t("insights.exporting")
        : building
          ? t("insights.buildingFile")
          : t("insights.export")}
    </button>
  );
}
