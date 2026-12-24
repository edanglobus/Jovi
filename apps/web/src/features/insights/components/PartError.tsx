import { Button, ChartCard } from "@jovi/ui/web";
import { t } from "../../../i18n";

/** A card whose own ask failed, in its place; the rest of the page stays. */
export function PartError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <ChartCard
        title={title}
        action={
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t("ui.error.retry")}
          </Button>
        }
      />
    </div>
  );
}
