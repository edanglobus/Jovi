// Cancel invite (B479): asked first, sent once. A failure stays in the dialog with its reason.
import { codeOf, firstNameOf, type PendingInvite } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";
import { inviteGoneText, isRefused } from "../../ui";
import { stopInvite } from "../api";
import { memberErrorText } from "../member";

type Options = {
  businessId: string;
  invite: PendingInvite | null;
  onChanged: () => void;
  onLost: () => void;
  onClose: () => void;
};

export function useCancelInvite({ businessId, invite, onChanged, onLost, onClose }: Options) {
  const [asks, setAsks] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // A second press before the answer sends nothing; an answer after the panel closed shows nothing.
  const sending = useRef(false);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  function onFailed(code: string, name: string) {
    if (isRefused(code)) {
      onLost();
      return;
    }
    const gone = inviteGoneText(code, name);
    setBusy(false);
    setFailed(gone ?? memberErrorText(code));
    if (gone) onChanged();
  }

  async function onConfirm() {
    if (invite === null || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(null);
    const code = await stopInvite(businessId, invite.id).then(
      () => null,
      (error) => codeOf(error) ?? "internal_error",
    );
    sending.current = false;
    if (code === null || closed.current) onChanged();
    if (closed.current) return;
    if (code === null) onClose();
    else onFailed(code, firstNameOf(invite.name));
  }

  return {
    name: firstNameOf(invite?.name),
    asks: asks && invite !== null,
    busy,
    failed,
    onAsk: () => {
      setFailed(null);
      setAsks(true);
    },
    onKeep: () => {
      if (!sending.current) setAsks(false);
    },
    onConfirm: () => void onConfirm(),
  };
}
export type CancelInviteView = ReturnType<typeof useCancelInvite>;
