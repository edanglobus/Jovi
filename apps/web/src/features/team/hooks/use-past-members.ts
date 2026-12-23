// Past members' erase (B305): which person's confirm is open, Erase for good sent once, the
// confirm's error. A 200 reads the team again; a 403 or 404 hides the team, as a read's does.
// The words live in ../member.ts (B282's erase words).
import { codeOf, type PastMember } from "@jovi/shared";
import { openDrawer } from "@jovi/ui/web";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { eraseData, teamKey } from "../api";
import { eraseErrorText, firstName } from "../member";
import { isGone } from "../team";

type Target = { userId: string; name: string };

export type PastMembersView = {
  /** The person whose confirm is open; null when closed. */
  erasing: Target | null;
  busy: boolean;
  failed: string | null;
  onErase: (member: PastMember) => void;
  onKeep: () => void;
  onConfirm: () => void;
  /** For the confirm: the open panel once erased, as the row's button goes away. */
  returnTo: () => HTMLElement | null;
};

export function usePastMembers(businessId: string | null, onLost: () => void): PastMembersView {
  const queryClient = useQueryClient();
  const [erasing, setErasing] = useState<Target | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A second press before the answer sends nothing, even before the button re-renders off.
  const busy = useRef(false);
  // The open confirm as the answer lands: the owner may close it meanwhile (B258).
  const openNow = useRef<string | null>(null);

  const isErased = useRef(false);

  function open(target: Target | null) {
    openNow.current = target?.userId ?? null;
    if (target) isErased.current = false;
    setErasing(target);
    setFailed(null);
  }

  const mutation = useMutation({
    mutationFn: (target: Target) => eraseData(businessId as string, target.userId),
    onSuccess: (_answer, target) => {
      void queryClient.invalidateQueries({ queryKey: teamKey(businessId) });
      if (target.userId !== openNow.current) return;
      isErased.current = true;
      open(null);
    },
    onError: (error, target) => {
      const code = codeOf(error) ?? "internal_error";
      if (isGone(code)) {
        open(null);
        onLost();
        return;
      }
      if (target.userId === openNow.current) setFailed(eraseErrorText(code, target.name));
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  return {
    erasing,
    busy: mutation.isPending,
    failed,
    onErase: (member) => {
      if (member.erasedAt === null) open({ userId: member.userId, name: firstName(member) });
    },
    onKeep: () => open(null),
    returnTo: () => (isErased.current ? openDrawer() : null),
    onConfirm: () => {
      if (businessId === null || erasing === null || busy.current) return;
      busy.current = true;
      setFailed(null);
      mutation.mutate(erasing);
    },
  };
}
