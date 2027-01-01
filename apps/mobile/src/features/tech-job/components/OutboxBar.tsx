// Today: moves, photos and closes saved on this phone (F15) that the API refused, with the reason, until
// the tech dismisses them, and one row for the ones this phone can't read (B573). The waiting count is on the offline bar of every tab (B94).
// Specs: agent-os/specs/2026-12-14-2020-tech-offline, agent-os/specs/2026-12-15-0715-offline-moves
import { Button, GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { dismissAction, queueSummary } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";
import { notSentText } from "../not-sent";
import type { WaitsOf } from "../waits";
import { WaitsGroup } from "./WaitsGroup";

/** `works` and `jobs`: whose jobs they are, for the new look. */
export function OutboxBar({ works, jobs }: Pick<WaitsOf, "works" | "jobs">) {
  const saved = useCloseOutbox();
  const userId = useSignedIn()?.userId ?? null;
  const isNewLook = useIsNewLook();
  if (!saved) return null;
  if (isNewLook) {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    return <WaitsGroup saved={saved} of={{ works, jobs, userId, timeZone }} />;
  }
  const { notSent } = queueSummary(saved.items);
  if (notSent.length + saved.broken === 0) return null;
  return (
    <GroupCard role="alert">
      {notSent.map((action) => (
        <NotSentRow
          key={action.key}
          text={notSentText(action, userId)}
          dismiss={() => dismissAction(saved.outbox, saved.outbox.device, action)}
        />
      ))}
      {saved.broken > 0 && (
        <NotSentRow
          text={t("outbox.broken", { count: saved.broken })}
          dismiss={saved.outbox.dropBroken}
        />
      )}
    </GroupCard>
  );
}

function NotSentRow({ text, dismiss }: { text: string; dismiss: () => Promise<void> }) {
  return (
    <ListRow
      icon="warning"
      title={text}
      end={
        <Button
          variant="tertiary"
          size="sm"
          // A failed write keeps it listed, to dismiss again; reporting waits on Sentry (ADR 0005).
          onPress={() => void dismiss().catch(() => undefined)}
        >
          {t("outbox.dismiss")}
        </Button>
      }
    />
  );
}
