import { t } from "../../../i18n";
import { buttonStyle, Icon } from "../../ui";

/** Export to Excel; "Exporting…" and off while it runs, off offline (07 Offline). */
export function ExportButton({
  on,
  exporting,
  onPress,
}: {
  on: boolean;
  exporting: boolean;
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
      {exporting ? t("insights.exporting") : t("insights.export")}
    </button>
  );
}
