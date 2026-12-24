// Which invite the Team page has open in its side panel (B479): a new one or a waiting one. The
// form's own state is `useInvite` (features/ui), and lives only while the panel is open.
import type { PendingInvite } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useReturnFocus } from "../../ui";
import { teamKey } from "../api";

export type OpenInvite = { businessId: string; invite: PendingInvite | null };
export type TeamInvitesView = {
  open: OpenInvite | null;
  returnTo: () => HTMLElement | null;
  onNew: () => void;
  onOpen: (invite: PendingInvite) => void;
  onClose: () => void;
  /** An invite was made, sent again, canceled or is gone: the team is read again. */
  onChanged: () => void;
  /** Access is gone: closed, and the team is hidden until Try again. */
  onLost: () => void;
};

export function useTeamInvites(
  businessId: string | null,
  isRefused: boolean,
  onLost: () => void,
): TeamInvitesView {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<OpenInvite | null>(null);
  // Set during render, so B never shows an invite of A.
  if (open !== null && open.businessId !== businessId) setOpen(null);
  // It holds a name and a phone. Closed once per refusal, so Invite a tech is not a dead button.
  const [shownRefused, setShownRefused] = useState(isRefused);
  if (shownRefused !== isRefused) {
    setShownRefused(isRefused);
    if (isRefused) setOpen(null);
  }
  const focus = useReturnFocus(open === null ? null : (open.invite?.id ?? "new"));
  const show = (invite: PendingInvite | null) => {
    if (businessId === null) return;
    focus.remember(invite?.id ?? "new");
    setOpen({ businessId, invite });
  };
  return {
    open,
    returnTo: focus.returnTo,
    onNew: () => show(null),
    onOpen: show,
    onClose: () => {
      focus.closing();
      setOpen(null);
    },
    onChanged: () => void queryClient.invalidateQueries({ queryKey: teamKey(businessId) }),
    onLost: () => {
      setOpen(null);
      onLost();
    },
  };
}
