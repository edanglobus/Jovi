// The way back of a page (B820): it has the name of the page behind it.
import type { TextKey } from "../../i18n";
import { t } from "../../i18n";

/** What a navigator holds, as far as the way back needs it. */
export type Place = { index?: number | undefined; routes: readonly PlaceRoute[] };
type PlaceRoute = { key?: string | undefined; name: string; state?: Partial<Place> | undefined };

/** Every page with a fixed title. A page named by what it holds (a job, a person) is not here: "Back". */
export const pageNames: Readonly<Record<string, TextKey>> = {
  "(tabs)/today": "tabs.today",
  "(tabs)/jobs": "tabs.jobs",
  "(tabs)/money": "tabs.money",
  "(tabs)/calendar": "calendar.open",
  "(tabs)/my-schedule": "mySchedule.title",
  "(tabs)/me": "tabs.me",
  appearance: "appearance.title",
  "business/[businessId]/index": "businessSettings.back",
  "customers/index": "customers.title",
  help: "me.help.title",
  "history/index": "archive.title",
  "insights/index": "insights.title",
  "job-types/[businessId]": "businessSettings.jobTypes.title",
  "jobs-to-settle/[businessId]": "money.toSettle.title",
  "login-security": "me.login.title",
  "my-month": "myMonth.title",
  "my-week": "myWeek.title",
  notifications: "notifications.title",
  "notifications/settings": "notifications.settingsTitle",
  "settle-ups/index": "settleUps.title",
  "settle-ups/mine": "mySettleUps.title",
  "team/[businessId]": "team.title",
};

/** A page inside its own stack or the tabs, as one path; a stack's first page has the stack's name. */
const inside = (stack: string, name: string) => {
  // Expo Router keeps the whole app in a route of its own.
  if (stack === "__root") return name;
  return name === "index" ? stack : `${stack}/${name}`;
};

/** The path of what shows in a route. */
function shownIn({ name, state }: PlaceRoute): string {
  const open = state?.routes?.[state.index ?? state.routes.length - 1];
  if (open) return inside(name, open.name);
  // Tabs that were never left have no state yet: the first one shows.
  return name === "(tabs)" ? "(tabs)/today" : name;
}

const holds = (route: PlaceRoute, key: string) =>
  route.key === key || (route.state?.routes?.some((one) => one.key === key) ?? false);

/**
 * The name of the page behind the one with this key; null when nothing is behind it. `places`: its own
 * navigator first, then the ones around it.
 */
export function nameBehind(key: string, places: readonly Place[]): string | null {
  for (const [level, { routes, index }] of places.entries()) {
    const found = routes.findIndex((route) => holds(route, key));
    // A stack just opened may not hold its pages yet: then it is the one that shows.
    const here = found === -1 ? (index ?? routes.length - 1) : found;
    const behind = routes[here - 1];
    if (!behind) continue;
    const around = places[level + 1];
    const stack =
      around?.routes.find((route) => holds(route, key)) ?? around?.routes[around.index ?? 0];
    const shown = shownIn(behind);
    const name = stack ? inside(stack.name, shown) : shown;
    return t(pageNames[name] ?? "common.back");
  }
  return null;
}
