// Where a tech is now, in this app's words: beside the jobs of Today (B904) and in Team (B915).
import {
  type Board,
  type DayJob,
  type TechNow,
  type TodayTech,
  techLateLine,
  techNowLine,
  techsNow as techsOf,
} from "@jovi/shared";
import { t } from "../../i18n";
import { spanSince } from "./table";

const tools = (now: Date) => ({ t, span: (since: string) => spanSince(since, now) });

/** "At Lucy Hale's", "Next at 1:00 PM"; how late they are is not in it. */
export const techLine = (tech: TodayTech, timeZone: string): string =>
  techNowLine(tech, timeZone, t);

/** "25 min late to Owen" */
export const lateLine = (late: DayJob, now: Date): string | null => techLateLine(late, tools(now));

/** Everyone on the board, by id. */
export const techsNow = (board: Board, now: Date): ReadonlyMap<string, TechNow> =>
  techsOf(board, now, tools(now));
