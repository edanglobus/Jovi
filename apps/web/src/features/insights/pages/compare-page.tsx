// `/insights/compare`: Compare periods (design web reports-and-payroll, states from 07). Read only.
import { t } from "../../../i18n";
import {
  AppLink,
  Banner,
  buttonStyle,
  EmptyState,
  ErrorState,
  OfflineBanner,
  PageHeader,
  text,
} from "../../ui";
import { type CompareCards, type CompareMonths, fullYearHref, sameMonthLastYear } from "../compare";
import { CompareCard, CompareCardLoading } from "../components/CompareCard";
import { ExportButton } from "../components/ExportButton";
import { ExportResult } from "../components/ExportResult";
import { MonthMenu } from "../components/MonthMenu";
import { type CompareMenu, useCompare } from "../hooks/use-compare";
import type { ExportBanner, InsightsState } from "../insights";

const row = { display: "flex", flexWrap: "wrap", gap: "var(--space-lg)" } as const;

type ChipProps = {
  months: CompareMonths;
  choices: string[];
  menu: CompareMenu;
  onMenu: (open: CompareMenu) => void;
  onPick: (side: "a" | "b", month: string) => void;
  onShow: (months: CompareMonths) => void;
};

/**
 * Month A chip, "vs", month B chip, Same month last year (pressed while B is that), then Full year:
 * a link to the archive's year view of month A's year, never pressed (B239).
 */
function CompareChips({ months, choices, menu, onMenu, onPick, onShow }: ChipProps) {
  const lastYear = sameMonthLastYear(months.month);
  const pressed = months.with === lastYear;
  return (
    <div
      style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "var(--space-md)" }}
    >
      <MonthMenu
        shown={months.month}
        choices={choices}
        open={menu === "a"}
        onOpen={(open) => onMenu(open ? "a" : null)}
        onPick={(month) => onPick("a", month)}
      />
      <span style={{ ...text("subhead"), color: "var(--color-ink-muted)" }}>
        {t("insights.vs")}
      </span>
      <MonthMenu
        shown={months.with}
        choices={choices}
        open={menu === "b"}
        onOpen={(open) => onMenu(open ? "b" : null)}
        onPick={(month) => onPick("b", month)}
      />
      <button
        type="button"
        aria-pressed={pressed}
        onClick={() => onShow({ ...months, with: lastYear })}
        style={{
          ...buttonStyle("ghost"),
          ...(pressed && { background: "var(--color-accent-soft)", color: "var(--color-accent)" }),
        }}
      >
        {t("insights.sameMonthLastYear")}
      </button>
      <AppLink href={fullYearHref(months.month)} style={buttonStyle("ghost")}>
        {t("insights.fullYear")}
      </AppLink>
    </div>
  );
}

/** The page without hooks (data and state come in). Export to Excel: both months (B239). */
export function ComparePanel({
  state,
  months,
  cards,
  showExport,
  exporting,
  canExport,
  banner,
  onExport,
  onRetryExport,
  onRetry,
  ...chips
}: Omit<ChipProps, "months"> & {
  state: InsightsState;
  months: CompareMonths | null;
  cards: CompareCards | null;
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onExport: () => void;
  onRetryExport: () => void;
  onRetry: () => void;
}) {
  const header = (
    <PageHeader
      title={t("insights.compareTitle")}
      subtitle={t("insights.compareSubtitle")}
      actions={
        state === "no_access" || !showExport ? undefined : (
          <ExportButton on={canExport} exporting={exporting} onPress={onExport} />
        )
      }
    />
  );
  if (state === "no_access") {
    return (
      <>
        {header}
        <EmptyState icon="user" title={t("insights.noAccess")} body={t("insights.noAccessBody")} />
      </>
    );
  }
  if (state === "error" || (state !== "offline" && state !== "loading" && !cards)) {
    return (
      <>
        {header}
        <ErrorState title={t("insights.error")} onRetry={onRetry} />
      </>
    );
  }
  return (
    <>
      {header}
      <ExportResult banner={banner} onRetry={onRetryExport} />
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("insights.stale")}
          body={t("insights.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {months ? <CompareChips months={months} {...chips} /> : null}
      {state === "loading" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
          <p
            role="status"
            style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}
          >
            {t("insights.loading")}
          </p>
          <div style={row}>
            <CompareCardLoading />
            <CompareCardLoading />
            <CompareCardLoading />
          </div>
        </div>
      ) : null}
      {state !== "loading" && cards ? (
        <div style={row}>
          <CompareCard card={cards.a} />
          <CompareCard card={cards.b} />
          <CompareCard card={cards.difference} />
        </div>
      ) : null}
    </>
  );
}

/** `/insights/compare`: two months of the business side by side (F12, F9). */
export function ComparePage() {
  return <ComparePanel {...useCompare()} />;
}
