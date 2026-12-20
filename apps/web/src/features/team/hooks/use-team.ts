// The Team page's reads: members and pending invites of the shown business, both under
// `teamKey`, so an invite reads both again. A 403 or 404 (a read's or the invite's) hides all.
import { codeOf, type PendingInvite, type TeamMember } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useBusinesses } from "../../auth";
import { useOnline } from "../../ui";
import { membersQuery, readInvites, teamKey } from "../api";
import { isGone, type TeamPageState, teamBusiness, teamState } from "../team";

export type TeamView = {
  businessId: string | null;
  /** The token's actions in the shown business (the drawer's Erase card, B282). */
  actions: readonly string[];
  state: TeamPageState;
  /** Undefined while loading or after any failure: nothing old shows. Held while offline. */
  members: TeamMember[] | undefined;
  invites: PendingInvite[] | undefined;
  onRetry: () => void;
  /** Access went away (an invite answered 403 or 404): hide everything until Try again. */
  onLost: () => void;
};

const errorOf = (error: unknown): string | null =>
  error ? (codeOf(error) ?? "internal_error") : null;

export function useTeam(): TeamView {
  const businesses = useBusinesses();
  const businessId = teamBusiness(businesses);
  const online = useOnline();
  const [lost, setLost] = useState(false);
  // A new business starts clean, set during render so nothing of A shows on B.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setLost(false);
  }
  const enabled = businessId !== null;
  const members = useQuery({
    ...membersQuery(businessId as string),
    enabled,
  });
  const invites = useQuery({
    queryKey: [...teamKey(businessId), "invites"],
    queryFn: () => readInvites(businessId as string),
    enabled,
    gcTime: 0,
  });

  const errorCode = lost ? "forbidden" : (errorOf(members.error) ?? errorOf(invites.error) ?? null);
  const hasData = members.data !== undefined && invites.data !== undefined;
  const state = teamState({
    businessId,
    pending: members.isPending || invites.isPending,
    hasData,
    errorCode,
    online,
  });
  // Held rows show when ready or offline only; any failure (a 403 or 404 too) shows none.
  const shows = hasData && !isGone(errorCode) && (state === "ready" || state === "offline");

  return {
    businessId,
    actions: businessId === null ? [] : (businesses[businessId] ?? []),
    state,
    members: shows ? members.data?.members : undefined,
    invites: shows ? invites.data?.invites : undefined,
    onRetry: () => {
      setLost(false);
      void members.refetch();
      void invites.refetch();
    },
    onLost: () => setLost(true),
  };
}
