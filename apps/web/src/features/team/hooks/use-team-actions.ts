// The invite dialog: its fields, the send (one at a time), the join link shown once after a 201,
// and Copy link. A sent invite reads the team again. The words and checks live in ../team.ts.
import { inviteLink } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { codeOf } from "../../../api-failure";
import { sendInvite, teamKey } from "../api";
import {
  canSendInvite,
  checkInvite,
  EMPTY_INVITE,
  type InviteBody,
  type InviteErrors,
  type InviteForm,
  inviteErrorText,
  isGone,
} from "../team";

/** Shown once after a 201; gone when the dialog closes. */
export type SentInvite = { link: string; name: string; phone: string };

export type InviteView = {
  open: boolean;
  form: InviteForm;
  errors: InviteErrors;
  /** The failed send's reason; the fields stay. */
  failed: string | null;
  canSend: boolean;
  sent: SentInvite | null;
  copied: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (field: keyof InviteForm, value: string) => void;
  onSend: () => void;
  onCopy: () => void;
};

export function useInvite(businessId: string | null, onLost: () => void): InviteView {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<InviteForm>(EMPTY_INVITE);
  const [errors, setErrors] = useState<InviteErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<SentInvite | null>(null);
  const [copied, setCopied] = useState(false);
  // A second press before the answer sends nothing, even before the button re-renders off.
  const busy = useRef(false);

  const mutation = useMutation({
    // The 201 holds the join token: it leaves the cache when the dialog closes (reset, gcTime 0).
    gcTime: 0,
    mutationFn: (invite: InviteBody) => sendInvite(businessId as string, invite),
    onSuccess: ({ invite, token }) => {
      setSent({ link: inviteLink(token), name: invite.name, phone: invite.phone });
      void queryClient.invalidateQueries({ queryKey: teamKey(businessId) });
    },
    onError: (error) => {
      const code = codeOf(error) ?? "internal_error";
      if (isGone(code)) {
        // Access is gone: close and hide the team, as a read's 403 or 404 does.
        close();
        onLost();
        return;
      }
      setFailed(inviteErrorText(code));
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  function close() {
    setOpen(false);
    setForm(EMPTY_INVITE);
    setErrors({});
    setFailed(null);
    setSent(null);
    setCopied(false);
    mutation.reset();
  }

  return {
    open,
    form,
    errors,
    failed,
    canSend: canSendInvite(form) && !mutation.isPending,
    sent,
    copied,
    onOpen: () => setOpen(true),
    onClose: close,
    onChange: (field, value) => {
      setForm((now) => ({ ...now, [field]: value }));
      setErrors((now) => ({ ...now, [field]: undefined }));
    },
    onSend: () => {
      if (businessId === null || busy.current || !canSendInvite(form)) return;
      const checked = checkInvite(form);
      if (!checked.ok) {
        setErrors(checked.errors);
        return;
      }
      busy.current = true;
      setErrors({});
      setFailed(null);
      mutation.mutate(checked.invite);
    },
    onCopy: () => {
      if (!sent) return;
      // Copy can be refused; the link still shows to copy by hand.
      navigator.clipboard.writeText(sent.link).then(
        () => setCopied(true),
        () => undefined,
      );
    },
  };
}
