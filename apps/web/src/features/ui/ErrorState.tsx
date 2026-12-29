import { Button, EmptyState } from "@jovi/ui/web";
import { t } from "../../i18n";
import { objects } from "../brand";

/** The page or a part of it could not load: title, body, "Try again" (design v4 web-job-not-loaded). */
export function ErrorState({
  onRetry,
  title,
  body,
  retryVariant = "primary",
  isPage = false,
}: {
  onRetry: () => void;
  title?: string;
  body?: string;
  /** Secondary where the view already has its one primary button. */
  retryVariant?: "primary" | "secondary";
  /** The page's own content, not a panel's: the new look has its picture. */
  isPage?: boolean;
}) {
  return (
    <div role="alert">
      <EmptyState
        title={title ?? t("ui.error.title")}
        body={body ?? t("ui.error.body")}
        {...(isPage && { object: objects.works })}
      >
        <Button variant={retryVariant} onClick={onRetry}>
          {t("ui.error.retry")}
        </Button>
      </EmptyState>
    </div>
  );
}
