import { t } from "../../i18n";

/** Page still loading (01 Loading frame): a status line (`label`, else "Loading…") and skeleton blocks. */
export function LoadingState({ label }: { label?: string } = {}) {
  return (
    <div className="loading-state">
      <p role="status">{label ?? t("ui.loading")}</p>
      <div data-skeleton="" />
      <div data-skeleton="" />
      <div data-skeleton="" />
    </div>
  );
}
