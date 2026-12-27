// In the place of money that was not read, or while it is: what is wrong, and Try again after a failure.
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";

export function NotRead({
  state,
  message,
  onRetry,
}: {
  state: string;
  message: string | null;
  onRetry: () => void;
}) {
  return (
    <ReadNote
      text={message ?? ""}
      isError={state === "failed"}
      retry={state === "loading" ? undefined : { label: t("money.retry"), onPress: onRetry }}
    />
  );
}
