// Door of the calendar feature (B506): the page, the button on Jobs that opens it, and the query key's prefix:
// another feature that changes a job reads the calendar again (B250).
export { calendarKey, calendarRoute, type TodayView, todayViews } from "./calendar";
export { CalendarButton } from "./components/CalendarButton";
export { CalendarScreen } from "./screens/CalendarScreen";

// Nothing on Today any more; only its names, until PR 876 takes them out of `app/(tabs)/today.tsx`.
export const OwnerCalendars = (_: { businessIds: readonly string[] }) => null;
export const TodaySwitch = (_: { view: string; onChange: (view: "list" | "calendar") => void }) =>
  null;
