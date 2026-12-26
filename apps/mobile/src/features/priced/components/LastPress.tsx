// How the last press went, in the bar beside the button (B485): one line, and what to do next.
import { Button, FormNote } from "@jovi/ui";
import { t } from "../../../i18n";
import type { PressNotice } from "../priced-view";

export function LastPress({
  notice,
  busy,
  conflict,
  onShowSaved,
}: {
  notice: PressNotice | null;
  busy: boolean;
  /** "This estimate changed since you opened it". */
  conflict: string;
  onShowSaved: () => void;
}) {
  if (!notice) return null;
  if (notice.kind === "done") return <FormNote announce>{notice.line}</FormNote>;
  if (notice.kind === "refused") return <FormNote tone="error">{notice.line}</FormNote>;
  const isConflict = notice.kind === "conflict";
  return (
    <>
      <FormNote tone="error">{isConflict ? conflict : notice.line}</FormNote>
      {isConflict ? <FormNote>{t("priced.conflictBody")}</FormNote> : null}
      <Button
        variant="tertiary"
        size="sm"
        disabled={busy}
        onPress={isConflict ? onShowSaved : notice.onRetry}
      >
        {t(isConflict ? "priced.showSaved" : "priced.tryAgain")}
      </Button>
    </>
  );
}
