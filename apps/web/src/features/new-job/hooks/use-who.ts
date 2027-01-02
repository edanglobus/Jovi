// Who gets it: the board's techs while the drawer is open, who of them is free at the chosen time, and
// what the pick sends. Specs: agent-os/specs/2026-12-23-2115-who-is-free-later, 2026-12-27-1120-new-job-any-order
import { codeOf, isGoneCode, type JobType, type LaterTime, laterTime, techsOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useSettled, useVisible } from "../../ui";
import { freeAtQuery, techsQuery } from "../api";
import { draftLength, type NewJobDraft } from "../form";
import {
  askLabel,
  busyNow,
  freeOf,
  isWhoMissing,
  mainLabel,
  settledPick,
  tapped,
  techsOfPick,
  type WhoCan,
  type WhoView,
  whoCard,
} from "../who";
import { useRenderAt } from "./use-render-at";

/** Who is free then: null when not asked or it failed; `isAsking` from the first key press on. */
function useFreeAt(businessId: string, time: LaterTime | null, visible: boolean) {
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
  const can: WhoCan = {
    canAssign: held.includes("job.assign"),
    canAccept: held.includes("job.accept"),
    canList: held.includes("job.view_all"),
  };
  const visible = useVisible();
  const { board, techs } = useTechs(
    { businessId, userId, canRead: businessId !== "" && can.canAssign && can.canList },
    visible,
  );
  const isNow = draft.when === "now";
  const minutes = jobType && draftLength(draft, jobType);
  const { then, isAsking } = useFreeAt(
    businessId,
    techs === null || techs.others.length === 0
      ? null
      : laterTime({ ...draft, minutes }, new Date()),
    visible,
  );
  const view: WhoView = {
    pick: draft,
    can,
    isNow,
    techs,
    freeAt: then,
    isAsking,
    isLoading: board.isLoading,
    timeZone: board.data?.timeZone ?? "UTC",
  };
  const pick = settledPick(view);
  const [tech] = techsOfPick(view, pick);
  return {
    /** The choice as the card shows it: this is what is sent. */
    pick,
    who: pick.who,
    card: whoCard(view),
    /** The board's techs without the caller, in its order; null: may not be read, not here yet, or failed. */
    others: techs?.others ?? null,
    busyNow: busyNow(view),
    /** The caller, when they may take the job. */
    me: can.canAccept
      ? { id: userId, name: board.data?.techs.find(({ id }) => id === userId)?.name ?? null }
      : null,
    /** The tech who gets the job, when it goes to one by name. */
    tech: pick.who === "one" ? tech : undefined,
    takerId: pick.who === "me" ? userId : pick.who === "one" ? pick.techId : null,
    /** The pick after a press on this tech. */
    tapped: (id: string) => tapped(view, id),
    isFailed: techs === null && can.canList && !board.isLoading,
    isRefused: isGoneCode(codeOf(board.error)),
    retry: () => void board.refetch(),
    label: mainLabel(view),
    /** The same on New job's one page (B1036). */
    askLabel: askLabel(view),
    /** Nobody is free and nobody is picked: nothing to send yet. */
    isMissing: isWhoMissing(view),
    sendTo: {
      freeTechIds: freeOf(view)?.map((one) => one.id),
      isLater: !isNow && techs !== null,
      me: userId,
    },
  };
}
