// Invitation screen and Join sheet (B38): the preview read, the other businesses and Join this
// business. Rules in ../join-invite.ts. The token stays in memory (route state or inviteTokens).
import { inviteTokenFrom, listMyBusinesses } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { useRef, useState } from "react";
import { api, refreshSession, useSignedIn } from "../../auth";
import {
  type InvitationLoad,
  invitationKey,
  invitationView,
  inviteTokens,
  type JoinOutcome,
  joinBusiness,
  joinSheetView,
  readInvitation,
} from "../join-invite";

const call: typeof api.call = (route, input) => api.call(route, input);

/** The token of the last link that opened the app, or the one kept during log in. */
export function useOpenedInviteToken(): string | null {
  // Not `useURL`: a link tapped while the app is open comes before this screen, and it misses that.
  const url = Linking.useLinkingURL();
  return (url ? inviteTokenFrom(url) : null) ?? inviteTokens.peek();
}

export function useInvitation(token: string | null) {
  const query = useQuery({
    queryKey: invitationKey(token),
    queryFn: () =>
      token === null ? ({ status: "gone" } as const) : readInvitation({ call, token }),
    retry: false,
    gcTime: 0,
  });
  const load: InvitationLoad = query.isFetching
    ? { status: "loading" }
    : (query.data ?? { status: "loading" });
  return { load, view: invitationView(load), retry: () => void query.refetch() };
}

export function useJoinSheet(token: string, businessName: string) {
  const queryClient = useQueryClient();
  const mine = Object.keys(useSignedIn()?.businesses ?? {});
  const [outcome, setOutcome] = useState<JoinOutcome | null>(null);
  const [joining, setJoining] = useState(false);
  // Stops a second tap before React shows `joining`.
  const joiningRef = useRef(false);

  const myBusinesses = useQuery({
    queryKey: ["myBusinesses", "joinSheet"],
    queryFn: async () => {
      const answer = await call(listMyBusinesses, {});
      return answer.ok ? answer.value.businesses : [];
    },
  });
  const otherBusinesses = (myBusinesses.data ?? [])
    .map((business) => business.name)
    .filter((name) => name !== businessName);

  const join = async (): Promise<JoinOutcome | null> => {
    if (joiningRef.current) return null;
    joiningRef.current = true;
    setJoining(true);
    try {
      const done = await joinBusiness({ call, refreshSession, token, mine });
      setOutcome(done);
      if (done.kind === "joined" || done.kind === "already") await queryClient.invalidateQueries();
      return done;
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  return { view: joinSheetView({ businessName, otherBusinesses }), outcome, joining, join };
}
