// Invite a tech (B38): the business default read, the draft and Share invite link. Rules in
// ../invite-tech.ts. The token lives only inside shareInvite.
import { listMyBusinesses } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Share } from "react-native";
import { api } from "../../auth";
import {
  type InviteDraft,
  type InviteOutcome,
  inviteView,
  newInvite,
  pickCustom,
  pickDefault,
  readBusinessDefault,
  shareInvite,
  stepShare,
} from "../invite-tech";

const call: typeof api.call = (route, input) => api.call(route, input);

const share = (content: { title?: string; message: string }) => Share.share(content);

export function useInviteTech(businessId: string) {
  const [draft, setDraft] = useState<InviteDraft>(newInvite);
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null);
  const [sending, setSending] = useState(false);
  // Stops a second tap before React shows `sending`.
  const sendingRef = useRef(false);

  const split = useQuery({
    queryKey: ["inviteTech", "split", businessId],
    queryFn: () => readBusinessDefault({ call, businessId }),
  });
  const businesses = useQuery({
    queryKey: ["inviteTech", "businesses"],
    queryFn: async () => {
      const answer = await call(listMyBusinesses, {});
      return answer.ok ? answer.value.businesses : [];
    },
  });
  const businessDefault = split.data ?? null;
  const businessName = businesses.data?.find((b) => b.id === businessId)?.name ?? "";

  const change = (next: InviteDraft) => {
    setDraft(next);
    setOutcome(null);
  };

  const send = async (): Promise<InviteOutcome | null> => {
    if (sendingRef.current) return null;
    sendingRef.current = true;
    setSending(true);
    try {
      const done = await shareInvite({ call, share, businessId, businessName }, draft);
      setOutcome(done);
      if (done.kind === "shared") setDraft(newInvite());
      return done;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return {
    draft,
    view: inviteView(draft, { businessDefault }),
    businessName,
    outcome,
    sending,
    setName: (name: string) => change({ ...draft, name }),
    setPhone: (phone: string) => change({ ...draft, phone }),
    pick: (choice: "follow" | "custom") =>
      change(choice === "follow" ? pickDefault(draft) : pickCustom(draft, businessDefault)),
    step: (by: 1 | -1) => setDraft((now) => stepShare(now, by)),
    send,
  };
}
