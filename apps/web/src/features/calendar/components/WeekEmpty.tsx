import { t } from "../../../i18n";
import { EmptyState } from "../../ui";

/** The empty week card over the grid (design Week / Empty). New job waits for B101. */
export function WeekEmpty({ range, onThisWeek }: { range: string; onThisWeek: () => void }) {
  return (
    <div
      style={{
        position: "absolute",
        insetBlockStart: "50%",
        insetInlineStart: "50%",
        transform: "translate(-50%, -50%)",
        borderRadius: "var(--radius-lg)",
        border: "1px solid var(--color-separator)",
        background: "var(--color-surface)",
      }}
    >
      <EmptyState
        icon="calendar"
        title={t("calendar.emptyWeek")}
        body={t("calendar.emptyWeekBody", { range })}
        action={{ label: t("calendar.thisWeek"), onPress: onThisWeek }}
      />
    </div>
  );
}
