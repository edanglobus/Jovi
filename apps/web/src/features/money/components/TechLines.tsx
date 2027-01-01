// The jobs behind one tech's balance, a page at a time, in both looks of the tech's panel.
import { Button, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { ErrorState, LoadingState } from "../../ui";
import type { LinesView } from "../hooks/use-money";
import { LineList } from "./LineList";

export function TechLines({
  lines,
  timeZone,
  balanceCents,
  hasPrimary,
  first,
  total,
}: {
  lines: LinesView;
  timeZone: string;
  balanceCents: number;
  /** Settle up or the confirm step shows its primary button. */
  hasPrimary: boolean;
  /** The new look: their name is in the lines, which end with what they add up to and need no title. */
  first?: string;
  total?: { title: string; amount: string };
}) {
  if (lines.state === "loading") return <LoadingState label={t("money.lines.loading")} />;
  if (lines.state === "error") {
    return (
      <ErrorState
        title={t("money.lines.error")}
        onRetry={lines.onRetry}
        retryVariant={hasPrimary ? "secondary" : "primary"}
      />
    );
  }
  if (lines.entries.length === 0) return null;
  return (
    <DrawerSection {...(total === undefined && { title: t("money.lines.title") })}>
      <LineList
        entries={lines.entries}
        timeZone={timeZone}
        balanceCents={balanceCents}
        first={first ?? null}
        total={lines.hasMore ? undefined : total}
      />
      {lines.state === "more_failed" ? (
        <DrawerNote
          role="alert"
          action={
            <Button variant="secondary" size="sm" onClick={() => lines.onMore()}>
              {t("ui.error.retry")}
            </Button>
          }
        >
          {t("money.lines.moreError")}
        </DrawerNote>
      ) : lines.hasMore ? (
        <Button variant="tertiary" size="sm" onClick={() => lines.onMore()}>
          {t("money.lines.more")}
        </Button>
      ) : null}
    </DrawerSection>
  );
}
