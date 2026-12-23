// Who is free at the chosen time (B567): when it is asked, the read, and which answer counts. Plain, so
// vitest can test it without the shell door (expo). Spec: agent-os/specs/2026-12-23-2300-phone-who-is-free-later
import {
  type ApiResult,
  type JobType,
  type LaterTime,
  laterTime,
  listTechsFreeAt,
  type TechFreeAt,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { draftLength } from "./form";
import { type WhoView, whoOf } from "./who";

const REREAD_MS = 60_000;

/** What to ask about; null: no board, another choice than All free techs or One tech, or no whole time. */
export function timeToAsk(
  { draft, can, techs }: WhoView,
  jobType: JobType | undefined,
  now: Date,
): LaterTime | null {
  const who = whoOf(draft, can);
  if (!techs || (who !== "all" && who !== "assign")) return null;
  const { when, scheduledAt } = draft;
  return laterTime({ when, scheduledAt, minutes: jobType && draftLength(draft, jobType) }, now);
}

/** An answer with the time and length it is for. */
interface FreeAtAnswer extends LaterTime {
  techs: TechFreeAt[];
}

/** `api.call` from features/auth for this one route; tests pass a fake. */
type FreeAtCall = (
  route: typeof listTechsFreeAt,
  input: { query: { businessId: string } & LaterTime },
) => Promise<ApiResult<{ techs: TechFreeAt[] }>>;

/** Never kept: another look at the same time asks again. */
export const freeAtOptions = (businessId: string, asked: LaterTime | null, call: FreeAtCall) =>
  queryOptions({
    queryKey: ["newJob", "freeAt", businessId, asked?.start, asked?.minutes] as const,
    queryFn: asked
      ? async (): Promise<FreeAtAnswer> => {
          const { start, minutes } = asked;
          const query = { businessId, start, minutes };
          return { start, minutes, ...valueOrThrow(await call(listTechsFreeAt, { query })) };
        }
      : skipToken,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: REREAD_MS,
  });

/** The answer, only when it is for this time and length; a failed read may leave an old one, so none. */
export function answerFor(
  asked: LaterTime | null,
  { data, isError }: { data: FreeAtAnswer | undefined; isError: boolean },
): TechFreeAt[] | null {
  if (!asked || !data || isError) return null;
  return data.start === asked.start && data.minutes === asked.minutes ? data.techs : null;
}

/** The first answer is on its way. Once a read of this time failed it says so until one comes: each new try is
 * pending again, and the line must not go back to loading. */
export const isFirstAsk = (
  techs: TechFreeAt[] | null,
  { errorUpdateCount }: { errorUpdateCount: number },
): boolean => techs === null && errorUpdateCount === 0;

/** Runs once after this long, unless stopped before. */
export function settleAfter(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}
