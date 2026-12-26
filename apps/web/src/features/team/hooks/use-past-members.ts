// Past members' erase (B305): which person's confirm is open, Erase for good sent once, the
// confirm's error. A 200 reads the team again; a 403 or 404 hides the team, as a read's does.
// The words live in ../member.ts (B282's erase words).
import { codeOf, isGoneCode, type PastMember } from "@jovi/shared";
import { openDrawer, pageHeading } from "@jovi/ui/web";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { eraseData, teamKey } from "../api";
import { eraseErrorText, firstName } from "../member";

type Target = { businessId: string; userId: string; name: string };

export type PastMembersView = {
  /** The person whose confirm is open; null when closed. */
  erasing: Target | null;
  busy: boolean;
  failed: string | null;
  onErase: (member: PastMember) => void;
  onKeep: () => void;
  onConfirm: () => void;
  /** For the confirm: once erased the row's button goes away, so the open panel or the page's title. */
  returnTo: () => HTMLElement | null;
};

export function usePastMembers(
  businessId: string | null,
  isRefused: boolean,
  onLost: () => void,
  /** It failed after a refusal closed its confirm: the page says so (B700). */
  onHiddenFailure: (code: string, userId: string) => void,
  onErased: (userId: string) => void,
): PastMembersView {
  const queryClient = useQueryClient();
  const [erasing, setErasing] = useState<Target | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A second press before the answer sends nothing, even before the button re-renders off.
  const busy = useRef(false);
  // The open confirm as the answer lands: the owner may close it meanwhile (B258).
  const openNow = useRef<string | null>(null);

  const isErased = useRef(false);

  // Set during render, so B never shows or sends an erase asked in A.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setErasing(null);
    setFailed(null);
  }

  // The confirm names the person.
  if (isRefused && erasing !== null) {
    setErasing(null);
    setFailed(null);
  }

  const isOpenNow = (target: Target) =>
    target.businessId === businessId && target.userId === openNow.current;

  function open(target: Target | null) {
    openNow.current = target?.userId ?? null;
    if (target) isErased.current = false;
    setErasing(target);
    setFailed(null);
  }

  const mutation = useMutation({
    mutationFn: (target: Target) => eraseData(target.businessId, target.userId),
    onSuccess: (_answer, target) => {
      void queryClient.invalidateQueries({ queryKey: teamKey(target.businessId) });
      if (target.businessId === businessId) onErased(target.userId);
      if (!isOpenNow(target)) return;
      isErased.current = true;
      open(null);
    },
    onError: (error, target) => {
      if (target.businessId !== businessId) return;
      const code = codeOf(error) ?? "internal_error";
      // The person's own close clears `openNow`, a refusal doesn't.
      if (isOpenNow(target) && erasing === null) onHiddenFailure(code, target.userId);
      if (isGoneCode(code)) {
        open(null);
        onLost();
        return;
      }
      if (isOpenNow(target)) setFailed(eraseErrorText(code, target.name));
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
      if (businessId === null || member.erasedAt !== null) return;
      open({ businessId, userId: member.userId, name: firstName(member) });
    },
    onKeep: () => open(null),
    returnTo: () => (isErased.current ? (openDrawer() ?? pageHeading()) : null),
    onConfirm: () => {
      if (erasing === null || busy.current) return;
      busy.current = true;
      setFailed(null);
      mutation.mutate(erasing);
    },
  };
}
