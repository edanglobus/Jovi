import { createRoute } from "@tanstack/react-router";
import { CalendarPage } from "../features/calendar";
import { shellRoute } from "./shell";

export const calendarRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/calendar",
  component: CalendarPage,
});
