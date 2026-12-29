// Loading, failed and offline for the tech job screens (features.md: every screen has them).
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import type { ScreenState } from "../screen-state";
import { FullPage } from "./FullPage";

export function StateView({
  state,
  onRetry,
}: {
  state: Exclude<ScreenState, "ready" | "gone">;
  onRetry: () => void;
}) {
  return (
    <FullPage at="middle">
      <ReadNote
        isPage
        text={t(`techJob.${state}`)}
        isError={state === "failed"}
        retry={state === "loading" ? undefined : { label: t("techJob.retry"), onPress: onRetry }}
      />
    </FullPage>
  );
}
