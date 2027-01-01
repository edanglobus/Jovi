// Money's Look back comes only once it is asked for. Not by a lazy import of the door: that would bring every page of
// Insights into the web's first load.
import { lazy } from "react";

export const MonthsBack = lazy(async () => ({
  default: (await import("./components/MonthsBack")).MonthsBack,
}));
