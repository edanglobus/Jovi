// The Team row of Me in the new look (B935): its page and how many techs, for who manages one team. With several,
// each business has its own row and Team is inside it.
import { isRefused } from "@jovi/shared";
import { useSignedIn } from "../../auth";
import { canManageTeam, techCount } from "../team";
import { useTeamRead } from "./use-team";

export function useTeamRow() {
  const businesses = useSignedIn()?.businesses ?? {};
  const [businessId, ...others] = Object.keys(businesses).filter((id) =>
    canManageTeam(id, businesses),
  );
  const isOne = businessId !== undefined && others.length === 0;
  const { read } = useTeamRead(businessId ?? "", isOne);
  if (!isOne) return null;
  const { data } = read;
  return {
    href: `/team/${businessId}` as const,
    value: data && !isRefused(data) ? techCount(data.members) : null,
  };
}
