// Which look (B672) and background (B673) the app shows, the same in both apps. A choice on the person's own device.
import { type Look, SCENES, type Scene } from "@jovi/tokens";

export type { Look };

/** `device`: "Same as device" on the web, "Same as phone" on the phone. */
export const LOOK_CHOICES = ["light", "dark", "device"] as const;
export type LookChoice = (typeof LOOK_CHOICES)[number];

export const DEFAULT_LOOK_CHOICE: LookChoice = "light";

/** The saved word as a choice; one this version does not know is the default. */
export const lookChoiceOf = (saved: string | null): LookChoice =>
  LOOK_CHOICES.find((choice) => choice === saved) ?? DEFAULT_LOOK_CHOICE;

export function shownLook(choice: LookChoice, isDeviceDark: boolean): Look {
  if (choice === "device") return isDeviceDark ? "dark" : "light";
  return choice;
}

/**
 * The backgrounds (B673, B780) as Appearance lists them (B1022): the plain page and the calm colors, then the
 * ones with a drawing. `street`: the mascot's street.
 */
const REGULAR = ["clean", "sky", "sand", "sage"] as const;
const SPECIAL = ["street", ...SCENES] as const;
export const BACKGROUND_CHOICES = [...REGULAR, ...SPECIAL] as const;
export type BackgroundChoice = (typeof BACKGROUND_CHOICES)[number];

export type BackgroundGroup = "regular" | "special";
export const BACKGROUND_GROUPS: readonly {
  group: BackgroundGroup;
  choices: readonly BackgroundChoice[];
}[] = [
  { group: "regular", choices: REGULAR },
  { group: "special", choices: SPECIAL },
];

export const DEFAULT_BACKGROUND_CHOICE: BackgroundChoice = "clean";

/** The saved word as a choice; one this version does not know is the default. */
export const backgroundChoiceOf = (saved: string | null): BackgroundChoice =>
  BACKGROUND_CHOICES.find((choice) => choice === saved) ?? DEFAULT_BACKGROUND_CHOICE;

/** The drawing a background has behind Today's title (B780); null: it has none, or it is the street. */
export const sceneOf = (background: BackgroundChoice): Scene | null =>
  SCENES.find((scene) => scene === background) ?? null;

/** The part of the day's jobs that is done or canceled, 0 to 1. 0 with no jobs, or not known yet. */
export function dayShare(jobs: { toDo: number; closed: number } | null): number {
  const all = jobs ? jobs.toDo + jobs.closed : 0;
  return jobs && all > 0 ? jobs.closed / all : 0;
}

export interface StreetScene {
  sky: "morning" | "evening" | "night";
  /** What the mascot does there; null: he is not there. */
  pose: "wave" | "thumbs-up" | "asleep" | null;
}

const EVENING_HOUR = 17;

/**
 * The street behind Today. `hour`: the device's own, 0 to 23. `jobs`: the day's jobs still to do, and
 * done or canceled; null while they are not known.
 */
export function streetScene({
  look,
  hour,
  jobs,
}: {
  look: Look;
  hour: number;
  jobs: { toDo: number; closed: number } | null;
}): StreetScene {
  const isEvening = hour >= EVENING_HOUR;
  const lightSky = isEvening ? "evening" : "morning";
  const sky = look === "dark" ? "night" : lightSky;
  if (!jobs) return { sky, pose: null };
  if (!isEvening) return { sky, pose: "wave" };
  return { sky, pose: jobs.toDo === 0 && jobs.closed > 0 ? "asleep" : "thumbs-up" };
}
