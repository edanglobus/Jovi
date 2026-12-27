import "../calendar.css";
import type { Calendar, TimeOff } from "@jovi/shared";
import { CalendarList, Segmented, TechBoard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { dayBoard, EVERYONE, type JobActions, listView, techOptions } from "../blocks";
import type { HeldPicks } from "../hooks/use-list-picks";

/** The day or the seven days by time, for one tech or everyone: a phone's window has no room for columns. */
export function CalendarPhoneList({
  label,
  calendar,
  now,
  timeOff,
  actions,
  picks,
}: {
  label: string;
  calendar: Calendar;
  now: Date;
  timeOff: TimeOff[] | undefined;
  actions: JobActions;
  picks: HeldPicks;
}) {
  const { techId, setTechId, showsDone, onToggle } = picks;
  const options = techOptions(calendar);
  // A tech who left the days shown: everyone.
  const value = options.some((one) => one.value === techId) ? techId : EVERYONE;
  const board = dayBoard({ calendar, now, timeOff }, value);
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
        days={listView({ calendar, now }, actions, {
          techId: value === EVERYONE ? null : value,
          showsDone,
          onToggle,
        })}
      />
    </div>
  );
}
