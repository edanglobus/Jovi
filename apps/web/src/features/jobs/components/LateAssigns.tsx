// The page's banners for assigns that failed after their Choose a tech list closed (B443).
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { ChooseTechView } from "../hooks/use-choose-tech";

/** Sticky, so they show on a scrolled page too, above the table's own sticky labels. */
export function LateAssigns({ late }: { late: ChooseTechView["late"] }) {
  if (late.length === 0) return null;
  return (
    <div
      style={{
        position: "sticky",
        insetBlockStart: 0,
        zIndex: 1,
        // No row shows through between two banners.
        background: "var(--color-bg-page)",
      }}
    >
      {late.map((one) => (
        <Banner
          key={one.jobId}
          type="error"
          title={one.title}
          body={one.reason}
          action={{ label: t("ui.close"), onPress: one.onClose }}
        />
      ))}
    </div>
  );
}
