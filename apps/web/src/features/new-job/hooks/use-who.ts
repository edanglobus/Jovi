// Who gets it: the board's techs while the drawer is open, and what the pick sends.
import { techsOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useVisible } from "../../ui";
import { techsQuery } from "../api";
import type { NewJobDraft } from "../form";
import { mainLabel, type WhoCan, whoOf, whoOptions } from "../who";

export function useWho({
  businessId,
  held,
  userId,
  draft,
}: {
  businessId: string;
  held: readonly string[];
  userId: string;
  draft: NewJobDraft;
}) {
  const can: Required<WhoCan> = {
    canAssign: held.includes("job.assign"),
    canAccept: held.includes("job.accept"),
    canList: held.includes("job.view_all"),
  };
  const visible = useVisible();
  const query = techsQuery(businessId);
  const canRead = businessId !== "" && can.canAssign && can.canList;
  const board = useQuery({
    ...query,
    enabled: canRead,
    refetchInterval: visible ? query.refetchInterval : false,
  });
  const who = whoOf(draft, can);
  const isNow = draft.when === "now";
  // A failed read may be old news: then the API picks who gets the offer, as with no board.
  const techs = canRead && board.data && !board.isError ? techsOf(board.data.techs, userId) : null;
  const freeNow = isNow && techs ? techs.freeNow : null;
  const tech = techs?.others.find((one) => one.id === draft.techId);
  return {
    who,
    options: whoOptions({ ...can, who: draft.who }),
    isNow,
    others: techs?.others ?? null,
    /** null: a later time, or no board. */
    freeNow,
    tech,
    timeZone: board.data?.timeZone ?? "UTC",
    isLoading: board.isLoading,
    retry: () => void board.refetch(),
    label: mainLabel({
      who,
      freeNow: freeNow?.length ?? null,
      techName: tech === undefined ? undefined : tech.name,
    }),
    /** One tech, and none picked: nothing to send yet. */
    isMissing: who === "one" && tech === undefined,
    sendTo: {
      freeTechIds: freeNow?.map((one) => one.id),
      isLater: !isNow && techs !== null,
      me: userId,
    },
  };
}
