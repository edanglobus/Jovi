// "You know this one" (B866, human-touches 2-a-note-for-next-time): what the last visit left for this one,
// before the visit. Never note to the customer. Spec: agent-os/specs/2026-12-27-1425-note-for-next-time
import { canRemoveNote, DEFAULT_LOCALE, type NextTimeNote, noteBy } from "@jovi/shared";
import { Button, Dialog, GroupCard, InfoRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useRemoveNote } from "../hooks/use-remove-note";

export function NextTimeCard({
  businessId,
  note,
  timeZone,
  onRemoved,
}: {
  businessId: string;
  note: NextTimeNote;
  timeZone: string;
  /** Reads the job again. */
  onRemoved: () => void;
}) {
  const actions = useSignedIn()?.businesses[businessId] ?? [];
  const remove = useRemoveNote(businessId, note.id, onRemoved);
  if (remove.isRemoved) return null;
  return (
    <>
      <GroupCard
        title={t(note.isMine ? "nextTime.mine" : "nextTime.title")}
        action={
          canRemoveNote(note, actions) ? (
            <Button
              variant="tertiary"
              size="sm"
              aria-label={t("nextTime.removeName")}
              onPress={remove.onAsk}
            >
              {t("nextTime.remove")}
            </Button>
          ) : undefined
        }
      >
        <InfoRow
          icon="message"
          label={byLine(note, timeZone)}
          value={t("nextTime.quote", { text: note.text })}
        />
      </GroupCard>
      <Dialog
        visible={remove.isAsking}
        title={t("nextTime.ask")}
        body={t("nextTime.askBody")}
        failed={remove.hasFailed ? t("nextTime.failed") : null}
        main={{
          label: t("nextTime.remove"),
          danger: true,
          onPress: remove.onRemove,
          loading: remove.isRemoving,
        }}
        second={{ label: t("nextTime.keep"), onPress: remove.onKeep, disabled: remove.isRemoving }}
        onClose={remove.onKeep}
      />
    </>
  );
}

function byLine(note: NextTimeNote, timeZone: string): string {
  const { by, name, date } = noteBy(note, { locale: DEFAULT_LOCALE, timeZone });
  if (by === "me") return t("nextTime.byMe", { date });
  return by === null ? t("nextTime.byNobody", { date }) : t("nextTime.byName", { name, date });
}
