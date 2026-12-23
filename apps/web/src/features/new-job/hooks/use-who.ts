// Who gets it: the board's techs while the drawer is open, who of them is free at the chosen time, and
// what the pick sends. Spec: agent-os/specs/2026-12-23-2115-who-is-free-later
import { type JobType, jobLengthMinutesSchema, type TodayTech, techsOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useSettled, useVisible } from "../../ui";
import { freeAtQuery, techsQuery } from "../api";
import { draftLength, type NewJobDraft } from "../form";
import {
  freeThen,
  mainLabel,
  techLine,
  techThenLine,
  type WhoCan,
  whoOf,
  whoOptions,
} from "../who";
import { useRenderAt } from "./use-render-at";

/** The chosen time and length once both can be asked about; null: not now, not whole, or passed. */
function laterTime(draft: NewJobDraft, jobType: JobType | undefined) {
  const { when, scheduledAt } = draft;
  if (when === "now" || !scheduledAt || !jobType) return null;
  if (Date.parse(scheduledAt) <= Date.now()) return null;
  const minutes = jobLengthMinutesSchema.safeParse(draftLength(draft, jobType));
  return minutes.success ? { start: scheduledAt, minutes: minutes.data } : null;
}

/** Who is free then: null when not asked or it failed; `isAsking` from the first key press on. */
function useFreeAt(businessId: string, time: ReturnType<typeof laterTime>, visible: boolean) {
  // Once the time passes, the owner's next render has none: the old list and count go.
  useRenderAt(time?.start ?? null);
  const wanted = time && `${time.start} ${time.minutes}`;
  // Only the form's own time and length: an answer for an earlier one must never be counted.
  const isSettled = useSettled(wanted) === wanted;
  const query = freeAtQuery(businessId, isSettled ? time : null);
  const { data, isError } = useQuery({
    ...query,
    refetchInterval: visible ? query.refetchInterval : false,
  });
  const then = isError ? null : (data ?? null);
  return { then, isAsking: wanted !== null && !isError && then === null };
}

/** The board's techs; null: may not be read, not here yet, or failed. */
function useTechs(
  { businessId, userId, canRead }: { businessId: string; userId: string; canRead: boolean },
  visible: boolean,
) {
  const query = techsQuery(businessId);
  const board = useQuery({
    ...query,
    enabled: canRead,
    refetchInterval: visible ? query.refetchInterval : false,
  });
  // A failed read may be old news: then the API picks who gets the offer, as with no board.
  const techs = canRead && board.data && !board.isError ? techsOf(board.data.techs, userId) : null;
  return { board, techs };
}

export function useWho({
  businessId,
  held,
  userId,
  draft,
  jobType,
}: {
  businessId: string;
  held: readonly string[];
  userId: string;
  draft: NewJobDraft;
  jobType: JobType | undefined;
}) {
  const can: Required<WhoCan> = {
    canAssign: held.includes("job.assign"),
    canAccept: held.includes("job.accept"),
    canList: held.includes("job.view_all"),
  };
  const visible = useVisible();
  const { board, techs } = useTechs(
    { businessId, userId, canRead: businessId !== "" && can.canAssign && can.canList },
    visible,
  );
  const who = whoOf(draft, can);
  const isNow = draft.when === "now";
  const isForTechs = techs !== null && (who === "free" || who === "one");
  const { then, isAsking } = useFreeAt(
    businessId,
    isForTechs ? laterTime(draft, jobType) : null,
    visible,
  );
  const timeZone = board.data?.timeZone ?? "UTC";
  const freeLater = techs && then ? freeThen(techs.others, then) : null;
  const free = isNow ? (techs?.freeNow ?? null) : freeLater;
  const tech = techs?.others.find((one) => one.id === draft.techId);
  return {
    who,
    options: whoOptions({ ...can, who: draft.who }),
    isNow,
    others: techs?.others ?? null,
    /** Now or at the chosen time; null: not known. */
    free,
    /** The chosen time is being asked about. */
    isAsking,
    /** The word on one tech, now or then; none while it is not known. */
    lineOf: (one: TodayTech) => {
      if (isNow) return techLine(one, timeZone);
      const at = then?.find(({ techId }) => techId === one.id);
      return at && techThenLine(at, timeZone);
    },
    tech,
    isLoading: board.isLoading,
    retry: () => void board.refetch(),
    label: mainLabel({
      who,
      free: free?.length ?? null,
      techName: tech === undefined ? undefined : tech.name,
    }),
    /** One tech, and none picked: nothing to send yet. */
    isMissing: who === "one" && tech === undefined,
    sendTo: {
      freeTechIds: free?.map((one) => one.id),
      isLater: !isNow && techs !== null,
      me: userId,
    },
  };
}
