// The invite sheet's flow for one person and one business (B480). Rules in ../invite-flow.ts. The
// screen gives it a key, so another person, business or invite gets a new flow.
import { businessesFromToken, type PendingInvite } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Alert, Linking, Share } from "react-native";
import { api, sessionStore } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { createInviteFlow } from "../invite-flow";
import type { InviteFacts } from "../invite-view";
import { canManageTeam, inviteFactsOptions, keepOpened, openedInvite } from "../team";
import { useTeamRead } from "./use-team";

export const backToMe = () => (router.canGoBack() ? router.back() : router.replace("/me"));

/** Team's way back; a link that opened Team has nothing to go back to. */
export const backToBusiness = (businessId: string) =>
  router.canGoBack() ? router.back() : router.replace(`/business/${businessId}`);

/** Asked at each step, not at the last render: the session can end while a call is on its way. */
function isStillOwner(userId: string, businessId: string): boolean {
  const now = sessionStore.state();
  if (now.status !== "signed_in" || now.session.userId !== userId) return false;
  return canManageTeam(businessId, businessesFromToken(now.session.accessToken));
}

const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function useInvite(options: {
  userId: string;
  businessId: string;
  invite: PendingInvite | null;
}) {
  const { userId, businessId, invite } = options;
  const client = useQueryClient();
  const read = useQuery(inviteFactsOptions({ call: api.call, businessId, canOpen: true }));
  const known = read.data && "businessName" in read.data ? read.data : null;
  // Not one from an earlier sheet: the access may be back.
  const isRefused = read.isFetchedAfterMount && read.data !== undefined && known === null;
  const zone = useBusinessTimeZone(businessId);
  const facts: InviteFacts = {
    businessName: known?.businessName ?? null,
    defaultPercent: known?.defaultPercent ?? null,
    timeZone: zone ?? phoneZone(),
  };
  const latest = useRef(facts);
  latest.current = facts;

  const [flow] = useState(() =>
    createInviteFlow({
      call: api.call,
      client,
      businessId,
      invite,
      facts: () => latest.current,
      now: () => new Date(),
      mayManage: () => isStillOwner(userId, businessId),
      openUrl: (url) => Linking.openURL(url),
      share: Share.share,
      alert: Alert.alert,
      close: backToMe,
    }),
  );
  useEffect(() => {
    flow.open();
    return flow.leave;
  }, [flow]);
  // After `open`, which starts it anew.
  useEffect(() => {
    if (isRefused) flow.refuse();
  }, [flow, isRefused]);
  useSyncExternalStore(flow.subscribe, flow.state);

  const view = flow.view();
  const { step, title } = view;
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // A new step takes the sheet's place with no new page, so a screen reader is told.
    AccessibilityInfo.announceForAccessibility(title);
  }, [step, title]);
  return { view, flow };
}

/** The invite in the address. */
export function useOpenedInvite(businessId: string, inviteId: string) {
  const { read, readAgain, isReading } = useTeamRead(businessId);
  const opened = openedInvite(read, inviteId);
  const [held, setHeld] = useState<PendingInvite | null>(null);
  const invite = keepOpened(held, opened);
  if (invite !== held) setHeld(invite);
  return {
    opened: invite ? { kind: "found" as const, invite } : opened,
    isReading,
    readAgain: () => void readAgain(),
  };
}
