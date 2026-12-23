import { Button, EmptyState } from "@jovi/ui/web";
import { t } from "../../i18n";

/** The page or a part of it could not load: title, body, "Try again" (design v4 web-job-not-loaded). */
export function ErrorState({
  onRetry,
  title,
  body,
}: {
  onRetry: () => void;
  title?: string;
  body?: string;
}) {
  return (
    <div role="alert">
      <EmptyState title={title ?? t("ui.error.title")} body={body ?? t("ui.error.body")}>
        <Button onClick={onRetry}>{t("ui.error.retry")}</Button>
      </EmptyState>
    </div>
  );
}
