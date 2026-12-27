// "You know this one" in the job panel (B866): what the last visit left for this one, before the visit.
// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time
import { canRemoveNote, DEFAULT_LOCALE, type NextTimeNote, noteBy } from "@jovi/shared";
import { DrawerFacts, DrawerNote, DrawerSection, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { PanelCheck } from "../../ui";
import { useRemoveNote } from "../hooks/use-remove-note";

export function NextTimePart({
  businessId,
  actions,
  jobId,
  note,
  timeZone,
}: {
  businessId: string;
  actions: readonly string[];
  jobId: string;
  note: NextTimeNote;
  timeZone: string;
}) {
  const remove = useRemoveNote(businessId, jobId, note.id);
  if (remove.isRemoved) return null;
  return (
    <DrawerSection
      title={t(note.isMine ? "jobs.nextTime.mine" : "jobs.nextTime.title")}
      aside={
        canRemoveNote(note, actions) ? (
          <TextLink onClick={remove.onAsk} aria-label={t("jobs.nextTime.removeName")}>
            {t("jobs.nextTime.remove")}
          </TextLink>
        ) : undefined
      }
    >
      <DrawerFacts
        items={[
          {
            label: byLine(note, timeZone),
            value: t("jobs.nextTime.quote", { text: note.text }),
            wide: true,
          },
        ]}
      />
      {remove.isAsking ? (
        <PanelCheck
          title={t("jobs.nextTime.ask")}
          description={t("jobs.nextTime.askBody")}
          stay={{ label: t("jobs.nextTime.keep"), onPress: remove.onKeep }}
          go={{
            label: t("jobs.nextTime.remove"),
            onPress: remove.onRemove,
            disabled: remove.isRemoving,
            destructive: true,
          }}
        >
          {remove.hasFailed ? (
            <DrawerNote role="alert">{t("jobs.nextTime.failed")}</DrawerNote>
          ) : null}
        </PanelCheck>
      ) : null}
    </DrawerSection>
  );
}

function byLine(note: NextTimeNote, timeZone: string): string {
  const { by, name, date } = noteBy(note, { locale: DEFAULT_LOCALE, timeZone });
  if (by === "me") return t("jobs.nextTime.byMe", { date });
  return by === null
    ? t("jobs.nextTime.byNobody", { date })
    : t("jobs.nextTime.byName", { name, date });
}
