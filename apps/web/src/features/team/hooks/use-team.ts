// The Team page's reads: members, pending invites and, with team.erase, past members (B305) of
// the shown business, all under `teamKey`, so an invite or erase reads all again. A 403 or 404
// (a read's or an action's) hides all.
import {
  codeOf,
  isGoneCode,
  type PastMember,
  type PendingInvite,
  type TeamMember,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useBusinesses } from "../../auth";
import { useOnline } from "../../ui";
import { membersQuery, pastMembersQuery, readInvites, teamKey } from "../api";
import { hiddenEraseErrorText } from "../member";
import { type TeamPageState, teamBusiness, teamState } from "../team";

export type TeamView = {
  businessId: string | null;
  /** The token's actions in the shown business (the drawer's Erase card, B282). */
  actions: readonly string[];
  state: TeamPageState;
  /** Undefined while loading or after any failure: nothing old shows. Held while offline. */
  members: TeamMember[] | undefined;
  invites: PendingInvite[] | undefined;
  /** Techs who left on their own; undefined as members, and always without team.erase. */
  pastMembers: PastMember[] | undefined;
  /** Who matches this text shows. Page state only, never in the URL. */
  search: string;
  onSearch: (text: string) => void;
  /** A read of it was refused. */
  isRefused: boolean;
  onRetry: () => void;
  /** An erase failed with its confirm gone (B700); null: nothing to say. */
  eraseFailed: string | null;
  onEraseFailed: (code: string, userId: string) => void;
  /** Their data is erased after all: that line goes. */
  onErased: (userId: string) => void;
  onEraseFailedRead: () => void;
  /** Access went away (an invite answered 403 or 404): hide everything until Try again. */
  onLost: () => void;
};

const errorOf = (error: unknown): string | null =>
  error ? (codeOf(error) ?? "internal_error") : null;

/** Past members (B305), read only with team.erase; without it, ready and empty of errors. */
function usePastRead(businessId: string | null, reads: boolean) {
  const past = useQuery({ ...pastMembersQuery(businessId as string), enabled: reads });
  return {
    failure: reads ? past.error : null,
    ready: !reads || past.data !== undefined,
    pending: reads && past.isPending,
    rows: reads ? past.data?.pastMembers : undefined,
    refetch: () => {
      if (reads) void past.refetch();
    },
  };
}

export function useTeam(): TeamView {
  const businesses = useBusinesses();
  const businessId = teamBusiness(businesses);
  const online = useOnline();
  const queryClient = useQueryClient();
  const [lost, setLost] = useState(false);
  const [search, setSearch] = useState("");
  const [eraseFailed, setEraseFailed] = useState<{ userId: string; text: string } | null>(null);
  // A new business starts clean, set during render so nothing of A shows on B.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setLost(false);
    setSearch("");
    setEraseFailed(null);
  }
  const enabled = businessId !== null;
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  // Without team.erase the read is not sent (the API would answer 403).
  const readsPast = enabled && actions.includes("team.erase");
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
  const past = usePastRead(businessId, readsPast);

  const errorCode = lost
    ? "permission_denied"
    : (errorOf(members.error) ?? errorOf(invites.error) ?? errorOf(past.failure));
  const isRefused = [members.error, invites.error, past.failure].some((error) =>
    isGoneCode(codeOf(error)),
  );
  const hasData = members.data !== undefined && invites.data !== undefined && past.ready;
  const state = teamState({
    businessId,
    pending: members.isPending || invites.isPending || past.pending,
    hasData,
    errorCode,
    online,
  });
  // Held rows show when ready or offline only; any failure (a 403 or 404 too) shows none.
  const shows = hasData && !isGoneCode(errorCode) && (state === "ready" || state === "offline");

  return {
    businessId,
    actions,
    state,
    members: shows ? members.data?.members : undefined,
    invites: shows ? invites.data?.invites : undefined,
    pastMembers: shows ? past.rows : undefined,
    search,
    onSearch: setSearch,
    onRetry: () => {
      setLost(false);
      void members.refetch();
      void invites.refetch();
      past.refetch();
    },
    isRefused,
    eraseFailed: eraseFailed?.text ?? null,
    onEraseFailed: (code, userId) => setEraseFailed({ userId, text: hiddenEraseErrorText(code) }),
    onErased: (userId) => setEraseFailed((now) => (now?.userId === userId ? null : now)),
    onEraseFailedRead: () => setEraseFailed(null),
    onLost: () => {
      setLost(true);
      // Not only hidden: a Try again with no connection would show them again.
      void queryClient.resetQueries({ queryKey: teamKey(businessId) });
    },
  };
}
