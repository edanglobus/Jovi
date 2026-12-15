import type { JobSearchPage } from "@jovi/shared";
import { t } from "../../../i18n";
import { Icon, type IconName, text } from "../../ui";
import { showingText } from "../jobs";

function Arrow({
  label,
  icon,
  on,
  onPress,
}: {
  label: string;
  icon: IconName;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!on}
      onClick={onPress}
      style={{
        display: "flex",
        padding: "var(--space-xs)",
        border: "none",
        borderRadius: "var(--radius-sm)",
        background: "none",
        color: on ? "var(--color-ink)" : "var(--color-ink-muted)",
        cursor: on ? "pointer" : "default",
      }}
    >
      <Icon name={icon} flip />
    </button>
  );
}

/** "Showing 1–25 of 40 jobs" with back and ahead (design 03 footer). */
export function PagingFooter({
  page,
  pageNumber,
  onBack,
  onAhead,
}: {
  page: JobSearchPage;
  pageNumber: number;
  onBack: () => void;
  onAhead: () => void;
}) {
  return (
    <footer
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "var(--space-md) var(--space-lg)",
      }}
    >
      <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
        {showingText(page, pageNumber)}
      </p>
      <div style={{ display: "flex", gap: "var(--space-sm)" }}>
        <Arrow
          label={t("jobs.previousPage")}
          icon="chevron-left"
          on={pageNumber > 1}
          onPress={onBack}
        />
        <Arrow
          label={t("jobs.nextPage")}
          icon="chevron-right"
          on={page.nextCursor !== null}
          onPress={onAhead}
        />
      </div>
    </footer>
  );
}
