// Which days the calendar shows, and their read. In the new look (B932) the seven days are read at once, also
// when one of them shows: the week line over it says how full each one is.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { type Calendar, calendarDay } from "@jovi/shared";
import { useMemo, useState } from "react";
import { askedDay, type CalendarView, shiftDay, shownDay, toolbarTitle } from "../calendar";
import { type PickedDay, pickDay, shiftWeek } from "../calendar-look";
import { useCalendar } from "./use-calendar";

/** Null: today, by the browser's date until the first read says where the business is. */
function useAskedDay(now: Date) {
  const [picked, setPicked] = useState<PickedDay>(null);
  const [zone, setHeld] = useState<string | null>(null);
  const setZone = (read: string | undefined) => {
    if (read && read !== zone) setHeld(read);
  };
  const today = askedDay(null, zone, now);
  return { day: picked?.day ?? today, from: picked?.from ?? today, today, setPicked, setZone };
}

/** One day as it is part of the seven, else what was read. */
function usePart(read: Calendar | undefined, day: string | null): Calendar | undefined {
  // The same object until the next read: the open job and Assign look at it.
  return useMemo(() => (read && day ? calendarDay(read, day) : read), [read, day]);
}

export function useShownDays(input: {
  view: CalendarView;
  now: Date;
  isNewLook: boolean;
  isPhone: boolean;
}) {
  const { view, now, isNewLook, isPhone } = input;
  const { day, from, today, setPicked, setZone } = useAskedDay(now);
  const read = useCalendar(isNewLook ? "week" : view, isNewLook ? from : day);
  // After a 403 or 404 nothing held may show, the open job's panel either.
  const days = read.state === "error" ? undefined : read.calendar;
  const calendar = usePart(days, isNewLook && view === "day" ? day : null);
  setZone(calendar?.timeZone);
  const asked = isNewLook && view === "week" ? from : day;
  const shown = shownDay(calendar, asked);
  const setDay = (next: string) => setPicked({ from: next, day: next });
  return {
    ...read,
    calendar,
    shown,
    today,
    isNow: shown === today,
    /** Null: already there. In the new look today is the first of the seven: after midnight it is not. */
    onToday: shown === today && (!isNewLook || from === today) ? null : () => setPicked(null),
    /** The first day read, which stays while another day of the seven is pressed. */
    readFrom: days?.from ?? null,
    /** A day of the seven: they stay as they are in the new look. */
    onDay: (next: string) => (isNewLook ? setPicked(pickDay(from, next, today)) : setDay(next)),
    /** The title and the arrows. */
    toolbar: isNewLook
      ? {
          isByWeek: true,
          title: toolbarTitle("week", from, isPhone),
          onBack: () => setPicked(shiftWeek({ from, day }, -1, today)),
          onAhead: () => setPicked(shiftWeek({ from, day }, 1, today)),
        }
      : {
          title: toolbarTitle(view, shown, isPhone),
          onBack: () => setDay(shiftDay(shown, view, -1)),
          onAhead: () => setDay(shiftDay(shown, view, 1)),
        },
    /** The week line over the day. */
    strip: isNewLook && view === "day" ? { from, day, today, week: days } : null,
  };
}
