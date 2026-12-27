// A tech's page (B624): the share, location switch and notes with one Save, and the days off, saved one by one. Rules in ../tech.ts.
import type { TeamMember, TimeOff } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import { firstName } from "../invite-view";
import { memberName, teamKey } from "../team";
import {
  type DaysForm,
  daysProblem,
  dropDaysOff,
  type Failed,
  isChanged,
  pickShare,
  saveDaysOff,
  saveTech,
  stepTechShare,
  techForm,
  withFirstDay,
} from "../tech";

type Input = { businessId: string; member: TeamMember; onRefused: () => void };

/** One call at a time. The ref stops a second tap before the button shows it is off. */
function useSend({ businessId, onRefused }: Omit<Input, "member">) {
  const client = useQueryClient();
  const [isSending, setIsSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const sending = useRef(false);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const send = async (ask: () => Promise<Failed | null>, onSaved: () => void) => {
    if (sending.current) return;
    sending.current = true;
    setIsSending(true);
    setFailed(null);
    const answer = await ask();
    // Awaited, so what was saved shows as soon as the button is on again.
    await client.invalidateQueries({ queryKey: teamKey(businessId) });
    sending.current = false;
    setIsSending(false);
    if (!isOpen.current) return;
    if (answer?.kind === "refused") onRefused();
    else if (answer) setFailed(answer.text);
    else {
      haptic("success");
      onSaved();
    }
  };
  return { isSending, failed, setFailed, send };
}

export function useTech(input: Input & { defaultPercent: number | null; onSaved: () => void }) {
  const { businessId, defaultPercent, onSaved } = input;
  // The tech as the page opened, then as this page saved it: a read behind it must not change what was typed.
  const [member, setMember] = useState(input.member);
  const [form, setForm] = useState(() => techForm(member));
  const { isSending, failed, setFailed, send } = useSend(input);
  const change = (next: (now: typeof form) => typeof form) => {
    setForm(next);
    setFailed(null);
  };
  return {
    form,
    failed,
    isSending,
    isChanged: isChanged(member, form),
    onNotes: (notes: string) => change((now) => ({ ...now, notes })),
    onLocation: (locationOn: boolean) => change((now) => ({ ...now, locationOn })),
    onPick: (share: "follow" | "custom") => change((now) => pickShare(now, share, defaultPercent)),
    onStep: (by: 1 | -1) => change((now) => stepTechShare(now, by, defaultPercent)),
    save: () =>
      send(async () => {
        const answer = await saveTech({ call: api.call, businessId, member, form });
        setMember(answer.member);
        return answer.failed;
      }, onSaved),
  };
}

export function useDaysOff(input: Input & { today: string | null }) {
  const { businessId, member, today } = input;
  const [form, setForm] = useState<DaysForm | null>(null);
  const { isSending, failed, setFailed, send } = useSend(input);
  const change = (next: DaysForm | null) => {
    setForm(next);
    setFailed(null);
  };
  const save = () => {
    if (!form) return;
    const problem = daysProblem(form, member.userId);
    if (problem) return setFailed(problem);
    const days = { ...form, userId: member.userId };
    const name = firstName(memberName(member));
    void send(
      () => saveDaysOff({ call: api.call, businessId, days, name }),
      () => setForm(null),
    );
  };
  return {
    form,
    failed,
    isSending,
    // Other days are another save, so they get an id of their own.
    onAdd: () => today && change({ id: randomUUID(), firstDay: today, lastDay: today }),
    onCancel: () => change(null),
    onFirstDay: (day: string) => form && change(withFirstDay(form, randomUUID(), day)),
    onLastDay: (day: string) => form && change({ ...form, id: randomUUID(), lastDay: day }),
    onSave: save,
    onRemove: ({ id }: TimeOff) =>
      void send(
        () => dropDaysOff({ call: api.call, businessId, id }),
        () => undefined,
      ),
  };
}
export type DaysOffForm = ReturnType<typeof useDaysOff>;
