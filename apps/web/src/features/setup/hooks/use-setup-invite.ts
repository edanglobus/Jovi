// Setup step 3's state (B290): the invite form, its lines, the send (one at a time), the join link
// shown once, Copy link, Skip and Done. Checks, words and the call are features/ui's (invite.ts).
// The business is the search's `businessId` (or the only one) with `team.manage` (B291):
// display only, the API checks.
import { codeOf, inviteLink } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useBusinesses, useOnce } from "../../auth";
import {
  checkInvite,
  EMPTY_INVITE,
  type InviteBody,
  type InviteErrors,
  type InviteForm,
  inviteErrorText,
  type SentInvite,
  sendInvite,
} from "../../ui";
import { type SetupSearch, setupBusiness } from "../setup-steps";

export function useSetupInvite() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  const businessId = setupBusiness(useBusinesses(), wanted, "team.manage");
  const navigate = useNavigate();
  const toHome = () => void navigate({ to: "/" });
  const [form, setForm] = useState<InviteForm>(EMPTY_INVITE);
  const [lines, setLines] = useState<InviteErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [sent, setSent] = useState<SentInvite | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, once } = useOnce();
  // The 201 holds the join token: gcTime 0 so it leaves the cache with the page.
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: ({ id, invite }: { id: string; invite: InviteBody }) => sendInvite(id, invite),
  });

  // No business to invite into: nothing to do here (the API would refuse anyway).
  useEffect(() => {
    if (businessId === null) void navigate({ to: "/" });
  }, [businessId, navigate]);

  const change = (field: keyof InviteForm) => (value: string) =>
    setForm((now) => ({ ...now, [field]: value }));

  const send = () =>
    once(async () => {
      if (businessId === null) return;
      const checked = checkInvite(form);
      setLines(checked.ok ? {} : checked.errors);
      if (!checked.ok) return;
      setFailed(null);
      try {
        const { invite, token } = await mutation.mutateAsync({
          id: businessId,
          invite: checked.invite,
        });
        setSent({ link: inviteLink(token), name: invite.name, phone: checked.invite.phone });
      } catch (error) {
        setFailed(inviteErrorText(codeOf(error) ?? "internal_error"));
      }
    });

  const copy = () => {
    if (!sent) return;
    // Copy can be refused; the link still shows to copy by hand.
    navigator.clipboard.writeText(sent.link).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  // Done and Skip drop the 201 (it holds the join token) before leaving.
  const leave = () => {
    mutation.reset();
    toHome();
  };

  return {
    form,
    lines,
    failed,
    busy,
    sent,
    copied,
    setPhone: change("phone"),
    setName: change("name"),
    setShare: change("share"),
    send,
    copy,
    skip: leave,
    done: leave,
  };
}
