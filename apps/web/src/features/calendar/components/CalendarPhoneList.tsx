import "../calendar.css";
import type { Calendar, TimeOff } from "@jovi/shared";
import { Button, CalendarList, Segmented, TechBoard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { dayBoard, EVERYONE, type JobActions, listView, techOptions } from "../blocks";
import type { CalendarLook } from "../calendar-look";
import type { HeldPicks } from "../hooks/use-list-picks";
import { nextFreeHour, type SlotActions } from "../slot";

/** The day or the seven days by time, for one tech or everyone: a phone's window has no room for columns. */
export function CalendarPhoneList({
  label,
  calendar,
  now,
  timeOff,
  actions,
  picks,
  slots,
  look,
}: {
  label: string;
  calendar: Calendar;
  now: Date;
  timeOff: TimeOff[] | undefined;
  actions: JobActions;
  picks: HeldPicks;
  slots: SlotActions;
  look: CalendarLook | undefined;
}) {
  const { techId, setTechId, showsDone, onToggle } = picks;
  const options = techOptions(calendar);
  // A tech who left the days shown: everyone.
  const value = options.some((one) => one.value === techId) ? techId : EVERYONE;
  const picked = value === EVERYONE ? null : value;
  const free = calendar.days === 1 && slots ? nextFreeHour(calendar, picked, now) : null;
  const board = dayBoard({ calendar, now, timeOff, look }, value);
  return (
    <div className="calendar-phone-list">
      {board ? (
        <TechBoard
          label={t("calendar.techs")}
          {...board}
          words={{
            everyone: t("calendar.everyone"),
            off: t("calendar.off"),
            all: t("calendar.allTechs", { count: board.lines.length }),
            fewer: t("calendar.fewerTechs"),
          }}
          onPick={(id) => setTechId(id ?? EVERYONE)}
        />
      ) : (
        <Segmented
          label={t("calendar.techs")}
          options={options}
          value={value}
          onValueChange={setTechId}
        />
      )}
      <CalendarList
        label={label}
        days={listView({ calendar, now, look }, actions, {
          techId: picked,
          showsDone,
          onToggle,
        })}
      />
      {slots && free ? (
        <Button
          variant="secondary"
          icon="plus"
          onClick={() =>
            slots.onPick({
              businessId: slots.businessId,
              scheduledAt: free,
              techId: slots.canAssign ? picked : null,
            })
          }
        >
          {t("calendar.add")}
        </Button>
      ) : null}
    </div>
  );
}
