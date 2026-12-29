// The page's banners for assigns (B443), sends (B374), closes (B321), corrections (B469),
// edits (B550), cancels and Resends (B587) that failed after their panel closed, and closes that
// worked after a refusal (B700).
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { LateFailure } from "../hooks/use-late-failures";

/** Sticky, so they show on a scrolled page too, above the page's own sticky parts. */
export function LateAssigns({ late }: { late: LateFailure[] }) {
  if (late.length === 0) return null;
  return (
    <div
      style={{
        position: "sticky",
        insetBlockStart: 0,
        // Over the page's own top, which stays too (B952): what failed is read first.
        zIndex: 30,
        // No row shows through between two banners.
        background: "var(--color-bg-page)",
      }}
    >
      {late.map((one) => (
        <Banner
          key={`${one.jobId} ${one.title}`}
          type={one.isDone ? "success" : "error"}
          title={one.title}
          body={one.reason}
          action={{ label: t("ui.close"), onPress: one.onClose }}
        />
      ))}
    </div>
  );
}
