// The member drawer (B245): which tech is open, the share choice, Save, turn off with its
// confirm (and the tech's open jobs), turn back on, erase a turned off tech's data (B282).
// B469: the balance and today's jobs and a job of theirs in the same panel (use-tech-job.ts).
// Each action reads the team again; a 403 or 404 hides the team, as a read's does.
// The words and rules live in ../member.ts.
import { codeOf, isGoneCode, type JobListItem, type TeamMember } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  percentBody,
  type ShareChoice,
  splitQuery,
  stepPercent,
  useBusinessDay,
  useReturnFocus,
  type ZoneState,
} from "../../ui";
import {
  eraseData,
  membersQuery,
  type readMembers,
  readOpenJobs,
  setPercent,
  teamKey,
  turnOff,
  turnOn,
} from "../api";
import {
  canErase,
  eraseErrorText,
  firstName,
  memberErrorText,
  pickCustom,
  shareChanged,
  shareChoiceOf,
  withShare,
} from "../member";
import type { BalancesView } from "../team";
import { type TechJobView, useTechJob } from "./use-tech-job";

export type OpenJobs =
  | { state: "none" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; jobs: JobListItem[]; timeZone: string };

export type MemberView = TechJobView & {
  /** The open tech, from the team list's latest answer; null when the drawer is closed. */
  member: TeamMember | null;
  defaultPercent: number | null;
  choice: ShareChoice | null;
  /** The pick is not the saved share: the footer shows. */
  shareChanged: boolean;
  /** Said until the next pick or tech. */
  shareSaved: boolean;
  canSave: boolean;
  busy: boolean;
  /** The panel's failed save or turn on. */
  failed: { kind: "save" | "on"; reason: string } | null;
  confirm: { open: boolean; failed: string | null; openJobs: OpenJobs };
  /** The Erase card shows: turned off, and the shown business's actions hold team.erase. */
  canErase: boolean;
  erase: { open: boolean; failed: string | null };
  returnTo: () => HTMLElement | null;
  onOpen: (userId: string) => void;
  onClose: () => void;
  onPickDefault: () => void;
  onPickCustom: () => void;
  onStep: (delta: number) => void;
  onSave: () => void;
  onCancelShare: () => void;
  onTurnOff: () => void;
  onKeepOn: () => void;
  onConfirmOff: () => void;
  onTurnOn: () => void;
  onErase: () => void;
  onKeepData: () => void;
  onConfirmErase: () => void;
};

type Change =
  | { kind: "save"; techPercent: number | null }
  | { kind: "off" }
  | { kind: "on" }
  | { kind: "erase"; name: string };
// The business too: an answer that lands after a change of business is not about this one.
type Action = Change & { businessId: string; userId: string };

/** Only a saved share is read from the answer: every action reads the team again. */
async function send(action: Action): Promise<{ percentInUse: number } | null> {
  const { businessId, userId } = action;
  if (action.kind === "save") {
    return (await setPercent(businessId, userId, action.techPercent)).member;
  }
  if (action.kind === "off") await turnOff(businessId, userId);
  if (action.kind === "on") await turnOn(businessId, userId);
  if (action.kind === "erase") await eraseData(businessId, userId);
  return null;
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
  balances: BalancesView,
  onLost: () => void,
  /** An erase failed with the tech hidden by a refusal: the page says so (B700). */
  onHiddenFailure: (code: string, userId: string) => void,
  onErased: (userId: string) => void,
): MemberView {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  // null: untouched, the member's own choice shows.
  const [picked, setPicked] = useState<ShareChoice | null>(null);
  const [shareSaved, setShareSaved] = useState(false);
  const [failed, setFailed] = useState<MemberView["failed"]>(null);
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
  const held = useQuery({
    queryKey: [...teamKey(businessId), "openJobs", member?.userId],
    queryFn: () => readOpenJobs(asksJobs as string, member?.userId as string),
    enabled: asksJobs !== null,
    gcTime: 0,
  });
  // The business default (B254). Pending or failed: no number; the team list's errors decide.
  const split = useQuery(splitQuery(businessId));

  function clear() {
    setOpenId(null);
    setPicked(null);
    setShareSaved(false);
    setFailed(null);
    setConfirmOpen(false);
    setConfirmFailed(null);
    setEraseOpen(false);
    setEraseFailed(null);
  }

  function close() {
    openNow.current = null;
    clear();
  }

  // Set during render, so B never shows a tech, a job or a typed share of A.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    clear();
  }
  const techJob = useTechJob(businessId, member?.userId ?? null, actions, balances);
  const focus = useReturnFocus(openId);

  const isOpenNow = (action: Action) =>
    action.businessId === businessId && action.userId === openNow.current;

  function showFailure(action: Action, code: string) {
    if (action.kind === "erase") setEraseFailed(eraseErrorText(code, action.name));
    else if (action.kind === "off") setConfirmFailed(memberErrorText(code));
    else setFailed({ kind: action.kind, reason: memberErrorText(code) });
  }

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: (answer, action) => {
      // The list says the new share at once, before it is read again.
      if (action.kind === "save" && answer) {
        const saved = { techPercent: action.techPercent, percentInUse: answer.percentInUse };
        queryClient.setQueryData<Awaited<ReturnType<typeof readMembers>>>(
          membersQuery(action.businessId).queryKey,
          (list) => list && { ...list, members: withShare(list.members, action.userId, saved) },
        );
      }
      void queryClient.invalidateQueries({ queryKey: teamKey(action.businessId) });
      if (action.kind === "erase" && action.businessId === businessId) onErased(action.userId);
      if (!isOpenNow(action)) return;
      // Erased: the person leaves the list, so the drawer goes too.
      if (action.kind === "erase") close();
      if (action.kind === "off") {
        setConfirmOpen(false);
        setPicked(null);
      }
      if (action.kind === "save") {
        // A share picked while this one was on its way stays picked.
        setPicked((now) => (now && percentBody(now) !== action.techPercent ? now : null));
        setShareSaved(true);
      }
    },
    onError: (error, action) => {
      const code = codeOf(error) ?? "internal_error";
      if (action.businessId !== businessId) return;
      const isHidden = action.kind === "erase" && isOpenNow(action) && member === null;
      if (isHidden) onHiddenFailure(code, action.userId);
      if (isGoneCode(code)) {
        // Access is gone: close and hide the team until Try again.
        close();
        onLost();
        return;
      }
      if (!isHidden && isOpenNow(action)) showFailure(action, code);
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  function run(change: Change) {
    if (businessId === null || member === null || busy.current) return;
    busy.current = true;
    setFailed(null);
    setConfirmFailed(null);
    setEraseFailed(null);
    mutation.mutate({ ...change, businessId, userId: member.userId });
  }

  const openJobs = openJobsOf(asksJobs !== null, held, zone);
  const editable = member?.active === true;
  const changed = editable && choice !== null && shareChanged(member, choice);
  const pick = (next: ShareChoice | null) => {
    setPicked(next);
    setShareSaved(false);
    setFailed(null);
  };

  return {
    member,
    defaultPercent: split.data?.split.defaultTechPercent ?? null,
    choice,
    shareChanged: changed,
    shareSaved: shareSaved && !changed,
    canSave: changed && !mutation.isPending,
    busy: mutation.isPending,
    failed,
    confirm: { open: confirmOpen && member !== null, failed: confirmFailed, openJobs },
    canErase: member !== null && canErase(member, actions),
    erase: { open: eraseOpen && member !== null, failed: eraseFailed },
    ...techJob,
    returnTo: focus.returnTo,
    onOpen: (userId) => {
      techJob.onLeaveJob();
      focus.remember(userId);
      close();
      openNow.current = userId;
      setOpenId(userId);
    },
    onClose: () => {
      techJob.onLeaveJob();
      focus.closing();
      close();
    },
    onPickDefault: () => {
      if (editable) pick({ kind: "default" });
    },
    onPickCustom: () => {
      if (editable && member && choice?.kind !== "custom") pick(pickCustom(member));
    },
    onStep: (delta) => {
      if (!editable || choice?.kind !== "custom") return;
      pick({ kind: "custom", percent: stepPercent(choice.percent, delta) });
    },
    onSave: () => {
      if (choice && changed) run({ kind: "save", techPercent: percentBody(choice) });
    },
    onCancelShare: () => pick(null),
    onTurnOff: () => {
      setConfirmFailed(null);
      setConfirmOpen(true);
    },
    onKeepOn: () => {
      setConfirmOpen(false);
      setConfirmFailed(null);
    },
    onConfirmOff: () => run({ kind: "off" }),
    onTurnOn: () => run({ kind: "on" }),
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
        run({ kind: "erase", name: firstName(member) });
      }
    },
  };
}
