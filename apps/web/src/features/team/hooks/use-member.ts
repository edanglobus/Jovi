// The member drawer (B245): which tech is open, the share choice, Save, turn off with its
// confirm (and the tech's open jobs), turn back on, erase a turned off tech's data (B282).
// Each action reads the team again; a 403 or 404 hides the team, as a read's does.
// The words and rules live in ../member.ts.
import { codeOf, type JobListItem, type TeamMember } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  percentBody,
  type ShareChoice,
  stepPercent,
  useBusinessDay,
  type ZoneState,
} from "../../ui";
import { eraseData, readOpenJobs, readSplit, setPercent, teamKey, turnOff, turnOn } from "../api";
import {
  canErase,
  eraseErrorText,
  firstName,
  memberErrorText,
  pickCustom,
  shareChanged,
  shareChoiceOf,
} from "../member";
import { isGone } from "../team";

export type OpenJobs =
  | { state: "none" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; jobs: JobListItem[]; timeZone: string };

export type MemberView = {
  /** The open tech, from the team list's latest answer; null when the drawer is closed. */
  member: TeamMember | null;
  defaultPercent: number | null;
  choice: ShareChoice | null;
  canSave: boolean;
  busy: boolean;
  /** The drawer's failed save or turn on. */
  failed: string | null;
  confirm: { open: boolean; failed: string | null; openJobs: OpenJobs };
  /** The Erase card shows: turned off, and the shown business's actions hold team.erase. */
  canErase: boolean;
  erase: { open: boolean; failed: string | null };
  onOpen: (userId: string) => void;
  onClose: () => void;
  onPickDefault: () => void;
  onPickCustom: () => void;
  onStep: (delta: number) => void;
  onSave: () => void;
  onTurnOff: () => void;
  onKeepOn: () => void;
  onConfirmOff: () => void;
  onTurnOn: () => void;
  onErase: () => void;
  onKeepData: () => void;
  onConfirmErase: () => void;
};

type Action =
  | { kind: "save"; userId: string; techPercent: number | null }
  | { kind: "off"; userId: string }
  | { kind: "on"; userId: string }
  | { kind: "erase"; userId: string; name: string };

/** The answer is not read: every action reads the team again. */
function send(businessId: string, action: Action): Promise<unknown> {
  if (action.kind === "save") return setPercent(businessId, action.userId, action.techPercent);
  if (action.kind === "off") return turnOff(businessId, action.userId);
  if (action.kind === "erase") return eraseData(businessId, action.userId);
  return turnOn(businessId, action.userId);
}

/** The confirm's box: nothing to ask, loading, failed, or the jobs with the business zone. */
function openJobsOf(
  asked: boolean,
  jobs: { isError: boolean; data?: { items: JobListItem[] } },
  zone: { zone: ZoneState; timeZone: string | null },
): OpenJobs {
  if (!asked) return { state: "none" };
  if (jobs.isError || zone.zone === "failed") return { state: "failed" };
  if (jobs.data && zone.timeZone) {
    return { state: "ready", jobs: jobs.data.items, timeZone: zone.timeZone };
  }
  return { state: "loading" };
}

export function useMember(
  businessId: string | null,
  members: TeamMember[] | undefined,
  actions: readonly string[],
  onLost: () => void,
): MemberView {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  // null: untouched, the member's own choice shows.
  const [picked, setPicked] = useState<ShareChoice | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmFailed, setConfirmFailed] = useState<string | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseFailed, setEraseFailed] = useState<string | null>(null);
  // A second press before the answer sends nothing, even before the button re-renders off.
  const busy = useRef(false);
  // The open tech as the answer lands: the owner may close or open another row meanwhile (B258).
  const openNow = useRef<string | null>(null);

  const member = members?.find((one) => one.userId === openId) ?? null;
  const choice = picked ?? (member ? shareChoiceOf(member) : null);
  const asksJobs = confirmOpen && member !== null && member.openJobs > 0 ? businessId : null;
  const zone = useBusinessDay(asksJobs);
  const jobs = useQuery({
    queryKey: [...teamKey(businessId), "openJobs", member?.userId],
    queryFn: () => readOpenJobs(asksJobs as string, member?.userId as string),
    enabled: asksJobs !== null,
    gcTime: 0,
  });
  // The business default (B254). Pending or failed: no number; the team list's errors decide.
  const split = useQuery({
    queryKey: [...teamKey(businessId), "split"],
    queryFn: () => readSplit(businessId as string),
    enabled: businessId !== null,
  });

  function open(userId: string | null) {
    openNow.current = userId;
    setOpenId(userId);
  }

  function close() {
    open(null);
    setPicked(null);
    setFailed(null);
    setConfirmOpen(false);
    setConfirmFailed(null);
    setEraseOpen(false);
    setEraseFailed(null);
  }

  const mutation = useMutation({
    mutationFn: (action: Action) => send(businessId as string, action),
    onSuccess: (_answer, action) => {
      void queryClient.invalidateQueries({ queryKey: teamKey(businessId) });
      if (action.userId !== openNow.current) return;
      // Erased: the person leaves the list, so the drawer goes too.
      if (action.kind === "save" || action.kind === "erase") close();
      if (action.kind === "off") setConfirmOpen(false);
    },
    onError: (error, action) => {
      const code = codeOf(error) ?? "internal_error";
      if (isGone(code)) {
        // Access is gone: close and hide the team until Try again.
        close();
        onLost();
        return;
      }
      if (action.userId !== openNow.current) return;
      if (action.kind === "erase") setEraseFailed(eraseErrorText(code, action.name));
      else if (action.kind === "off") setConfirmFailed(memberErrorText(code));
      else setFailed(memberErrorText(code));
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  function run(action: Action) {
    if (businessId === null || busy.current) return;
    busy.current = true;
    setFailed(null);
    setConfirmFailed(null);
    setEraseFailed(null);
    mutation.mutate(action);
  }

  const openJobs = openJobsOf(asksJobs !== null, jobs, zone);
  const editable = member?.active === true;

  return {
    member,
    defaultPercent: split.data?.split.defaultTechPercent ?? null,
    choice,
    canSave:
      editable &&
      choice !== null &&
      member !== null &&
      shareChanged(member, choice) &&
      !mutation.isPending,
    busy: mutation.isPending,
    failed,
    confirm: { open: confirmOpen && member !== null, failed: confirmFailed, openJobs },
    canErase: member !== null && canErase(member, actions),
    erase: { open: eraseOpen && member !== null, failed: eraseFailed },
    onOpen: (userId) => {
      close();
      open(userId);
    },
    onClose: close,
    onPickDefault: () => {
      if (editable) setPicked({ kind: "default" });
    },
    onPickCustom: () => {
      if (editable && member && choice?.kind !== "custom") setPicked(pickCustom(member));
    },
    onStep: (delta) => {
      if (!editable || choice?.kind !== "custom") return;
      setPicked({ kind: "custom", percent: stepPercent(choice.percent, delta) });
    },
    onSave: () => {
      if (!member || !choice || !editable || !shareChanged(member, choice)) return;
      run({ kind: "save", userId: member.userId, techPercent: percentBody(choice) });
    },
    onTurnOff: () => {
      setConfirmFailed(null);
      setConfirmOpen(true);
    },
    onKeepOn: () => {
      setConfirmOpen(false);
      setConfirmFailed(null);
    },
    onConfirmOff: () => {
      if (member) run({ kind: "off", userId: member.userId });
    },
    onTurnOn: () => {
      if (member) run({ kind: "on", userId: member.userId });
    },
    onErase: () => {
      setEraseFailed(null);
      setEraseOpen(true);
    },
    onKeepData: () => {
      setEraseOpen(false);
      setEraseFailed(null);
    },
    onConfirmErase: () => {
      if (member && canErase(member, actions)) {
        run({ kind: "erase", userId: member.userId, name: firstName(member) });
      }
    },
  };
}
