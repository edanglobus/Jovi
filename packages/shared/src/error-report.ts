// What may leave in an error report to Sentry (ADR 0005), for the API, the web and the phone. Pure: each
// app's adapter runs it as the last step before sending. It builds a new report from the fields named here,
// so nothing new leaves by itself. Spec: agent-os/specs/2026-12-27-1430-error-tracking

export type ReportingApp = "api" | "web" | "phone";

interface ReportFrame {
  filename?: string;
  function?: string;
  module?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
  platform?: string;
  instruction_addr?: string;
  addr_mode?: string;
  debug_id?: string;
}
interface ReportException {
  type?: string;
  value?: string;
  mechanism?: { type: string; handled?: boolean };
  stacktrace?: { frames?: ReportFrame[] };
}
/** The part of Sentry's event that we use. Its own type has these fields and more. */
export interface ErrorReport {
  event_id?: string;
  timestamp?: number;
  platform?: string;
  environment?: string;
  release?: string;
  dist?: string;
  tags?: Record<string, unknown>;
  contexts?: Record<string, Record<string, unknown> | undefined>;
  exception?: { values?: ReportException[] };
}

const KEPT = ["event_id", "timestamp", "platform", "level", "environment", "release", "dist"];
/** Sentry's own: ids of the source maps, and how it handles the report (no IP). Never our data. */
const KEPT_OF_SENTRY = ["debug_meta", "sdk", "sdkProcessingMetadata", "type"];
const KEPT_OF_FRAME = [
  "function",
  "module",
  "lineno",
  "colno",
  "in_app",
  "platform",
  "instruction_addr",
  "addr_mode",
  "debug_id",
];
const KEPT_TAGS = [
  "requestId",
  "route",
  "kind",
  "code",
  "alert",
  "reason",
  "businessId",
  "userId",
  "jobId",
  "queueItemId",
  "eventId",
];
const KEPT_CONTEXTS: Record<string, string[]> = {
  os: ["name", "version"],
  device: ["model", "family", "simulator"],
  app: ["app_version", "app_build"],
  browser: ["name", "version"],
};

/** An id, a code or a route pattern. No space, no `@`: so no name, address or email. */
const CODE_LIKE = /^[\w:/.*{}-]{1,200}$/;
const ERROR_NAME = /^[\w$.]{1,80}$/;
const MAX_TEXT = 300;

type Fields = Record<string, unknown>;

const pick = (from: object, names: readonly string[]): Fields =>
  Object.fromEntries(
    Object.entries(from).filter(([name, value]) => names.includes(name) && value !== undefined),
  );

const PLACEHOLDERS: [RegExp, string][] = [
  [/\b[a-z][\w+.-]*:\/\/\S+/gi, "[link]"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]"],
  // Before phones: an id may hold a long run of digits.
  [/\b(?=[\w.-]*\d)[\w-]+(?:\.[\w-]+)*\b/g, "[id]"],
  [/\+?\(?\d[\d\s().-]{5,}\d/g, "[phone]"],
];
/** Shorter words with a digit (`v1`, `iPhone17`) say something about the error. */
const MIN_ID_LENGTH = 20;

/** An opening quote follows no letter, so the `'` of "can't" is none. */
const QUOTED = [
  /(?<![\p{L}\p{N}])'(.*?)'(?![\p{L}\p{N}])/gsu,
  /(?<![\p{L}\p{N}])`(.*?)`(?![\p{L}\p{N}])/gsu,
  /“(.*?)”/gsu,
];
const FIELD_NAME = /^[a-z][\w.]{0,39}$/;
const FIELD_IN_QUOTES = /(?<!\w)"[a-z][\w.]{0,39}"(?!\w)/g;

/** Where data in quotes starts, or Infinity. A `"` that is no part of a quoted field name counts too. */
function dataStart(text: string): number {
  const others = text.replace(FIELD_IN_QUOTES, (field) => "_".repeat(field.length));
  const starts = QUOTED.flatMap((quoted) => [...others.matchAll(quoted)])
    .filter((one) => !FIELD_NAME.test(one[1] ?? ""))
    .map((one) => one.index);
  const double = others.indexOf('"');
  return Math.min(...starts, double < 0 ? Number.POSITIVE_INFINITY : double);
}

/**
 * Quoted data becomes `*`, as in the API's safe-error.ts. Data may hold quotes itself, so everything up to
 * the last quote goes. A broken JSON answer is quoted cut in two, so there all from its first quote goes.
 */
function withoutQuotes(text: string): string {
  if (/JSON/.test(text) && /["'`]/.test(text)) return `${text.slice(0, text.search(/["'`]/))}*`;
  const start = dataStart(text);
  if (start === Number.POSITIVE_INFINITY) return text;
  const end = Math.max(...['"', "'", "`", "”"].map((quote) => text.lastIndexOf(quote)));
  return end > start
    ? `${text.slice(0, start)}*${text.slice(end + 1)}`
    : `${text.slice(0, start)}*`;
}

/** An error's message without anything that may be a person's data. */
export function cleanReportText(text: string): string {
  const cleaned = PLACEHOLDERS.reduce(
    (out, [pattern, placeholder]) =>
      out.replace(pattern, (found) =>
        placeholder === "[id]" && found.length < MIN_ID_LENGTH ? found : placeholder,
      ),
    withoutQuotes(text),
  );
  return cleaned.slice(0, MAX_TEXT);
}

/** A page's address may hold a token (`/join#t=...`), so only a script keeps its path. */
function cleanFilename(filename: string): string {
  const path = filename.replace(/[?#].*$/s, "");
  const page = path.match(/^(https?:\/\/[^/]+)\//);
  return page?.[1] && !/\.m?js$/.test(path) ? page[1] : path;
}

function cleanException({ type, value, mechanism, stacktrace }: ReportException): ReportException {
  return {
    type: type && ERROR_NAME.test(type) ? type : "Error",
    ...(value === undefined ? {} : { value: cleanReportText(value) }),
    ...(mechanism && { mechanism: pick(mechanism, ["type", "handled"]) as typeof mechanism }),
    ...(stacktrace?.frames
      ? {
          stacktrace: {
            frames: stacktrace.frames.map((frame) => ({
              ...pick(frame, KEPT_OF_FRAME),
              ...(frame.filename ? { filename: cleanFilename(frame.filename) } : {}),
            })),
          },
        }
      : {}),
  };
}

function cleanTags(tags: Fields, app: ReportingApp): Fields {
  const known = Object.entries(pick(tags, KEPT_TAGS)).filter(
    ([, value]) => typeof value === "string" && CODE_LIKE.test(value),
  );
  return { app, ...Object.fromEntries(known) };
}

/** A new report with only what may leave, marked with the app it is from. */
export function cleanReport<T extends ErrorReport>(report: T, app: ReportingApp): T {
  const contexts = Object.entries(KEPT_CONTEXTS).flatMap(([name, fields]) => {
    const given = report.contexts?.[name];
    return given ? [[name, pick(given, fields)]] : [];
  });
  return {
    ...pick(report, [...KEPT, ...KEPT_OF_SENTRY]),
    tags: cleanTags(report.tags ?? {}, app),
    ...(contexts.length > 0 ? { contexts: Object.fromEntries(contexts) } : {}),
    ...(report.exception?.values
      ? { exception: { values: report.exception.values.map(cleanException) } }
      : {}),
  } as T;
}

const NOISE_NAMES = new Set(["AbortError", "NoAnswerInTime", "PageLoadError"]);
const NOISE_TEXT =
  /^(Failed to fetch|Load failed|NetworkError|Network request failed|ResizeObserver loop|Importing a module script failed|error loading dynamically imported module)/i;

/** No network, a stopped request or a file gone after a deploy: nothing for us to fix. For the web and phone. */
export function isReportNoise(error: unknown): boolean {
  return error instanceof Error && (NOISE_NAMES.has(error.name) || NOISE_TEXT.test(error.message));
}

const SAME_AGAIN_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

/**
 * Says if a report may leave: the same error once in 5 minutes, and `perHour` in all. One loop must not
 * use up the free plan's month. Keeps at most `perHour` errors in memory.
 */
export function createReportLimit({
  perHour,
  now = Date.now,
}: {
  perHour: number;
  now?: () => number;
}): (report: ErrorReport) => boolean {
  let hourStart = now();
  let sentThisHour = 0;
  let lastSent = new Map<string, number>();
  return (report) => {
    const at = now();
    if (at - hourStart >= HOUR_MS) {
      hourStart = at;
      sentThisHour = 0;
      lastSent = new Map([...lastSent].filter(([, sentAt]) => at - sentAt < SAME_AGAIN_MS));
    }
    const main = report.exception?.values?.at(-1);
    const step = main?.stacktrace?.frames?.at(-1);
    const key = JSON.stringify([
      main?.type,
      main?.value,
      step?.filename,
      step?.lineno,
      step?.colno,
      report.tags?.route,
    ]);
    const before = lastSent.get(key);
    if (before !== undefined && at - before < SAME_AGAIN_MS) return false;
    if (sentThisHour >= perHour) return false;
    lastSent.set(key, at);
    sentThisHour += 1;
    return true;
  };
}
