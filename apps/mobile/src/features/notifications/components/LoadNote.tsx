import { t } from "../../../i18n";
import { ReadNote } from "../../shell";

type Props = { state: "loading" | "failed" | "offline"; onRetry: () => void };

/** The place of the list or the switches while there is nothing to show. */
export function LoadNote({ state, onRetry }: Props) {
  return (
    <ReadNote
      isPage
      text={t(`notifications.${state}`)}
      isError={state === "failed"}
      retry={
        state === "loading" ? undefined : { label: t("notifications.retry"), onPress: onRetry }
      }
    />
  );
}
