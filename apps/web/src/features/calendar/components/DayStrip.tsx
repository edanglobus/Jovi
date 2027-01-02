import "../calendar.css";
import type { Calendar } from "@jovi/shared";
import { WeekStrip } from "@jovi/ui/web";
import { weekTitle } from "../calendar";
import { type CalendarLook, stripDays } from "../calendar-look";

/** The seven days over the one that shows (B932); nothing on today's page. */
export function DayStrip({
  strip,
  look,
  onDay,
}: {
  look: CalendarLook | undefined;
  /** `week` is undefined while its days are not read. */
  strip: { from: string; day: string; today: string; week: Calendar | undefined } | null;
  onDay: (day: string) => void;
}) {
  if (!strip) return null;
  return (
    <div className="calendar-strip">
      <WeekStrip
        label={weekTitle(strip.from)}
        days={stripDays(strip.from, strip.today, strip.week, look)}
        value={strip.day}
        onValueChange={onDay}
      />
    </div>
  );
}
