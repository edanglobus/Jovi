import { t } from "../../i18n";

/** A list's rows, drawn by ui.css: only the new look shows them (B931). */
const Rows = () => (
  <>
    <span />
    <span />
    <span />
  </>
);

/**
 * Page still loading (01 Loading frame): a status line (`label`, else "Loading…") and skeleton blocks.
 * `hasDayCard`: the first one is Today's blue card in the new look.
 */
export function LoadingState({ label, hasDayCard }: { label?: string; hasDayCard?: boolean } = {}) {
  return (
    <div className="loading-state" data-day-card={hasDayCard ? "" : undefined}>
      <p role="status">{label ?? t("ui.loading")}</p>
      <div data-skeleton="">
        <Rows />
      </div>
      <div data-skeleton="">
        <Rows />
      </div>
      <div data-skeleton="">
        <Rows />
      </div>
    </div>
  );
}
