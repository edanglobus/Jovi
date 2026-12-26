// The sheet of one job type, or of a new one (B582): what is typed, one Save at a time, and Stop offering.
// All of it lives only while the sheet is open: the screen keys the sheet.
import {
  type JobType,
  type JobTypeFailure,
  type JobTypeLines,
  linesOf,
  NOTHING_UNSURE,
  percentText,
  type SavedJobType,
  saveJobType,
  stopOffering,
  type TypedJobType,
  typedOf,
  type Unsure,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { api, sessionStore } from "../../auth";
import {
  type JobTypePick,
  jobTypeShareSheet,
  readShareSheet,
  startPick,
  stepPick,
} from "../job-types";
import { useIsOpen } from "./use-is-open";
import type { JobTypesList } from "./use-job-types";
import { jobTypesKey } from "./use-reads";

/** What the sheet opens on; `jobType` null: a new one. */
export type OpenedJobType = { jobType: JobType | null; techPercent: number | null };

type State = {
  saved: SavedJobType;
  unsure: Unsure;
  typed: Pick<TypedJobType, "name" | "min" | "max" | "questions">;
  pick: JobTypePick;
  /** The same for every try of one sheet. */
  addKey: string;
  /** The fields show their lines from the first Save on. */
  isChecked: boolean;
  /** Lines from the API's answer, until the next change. */
  refused: JobTypeLines;
  failure: JobTypeFailure | null;
  /** Save can't help any more. */
  isOver: boolean;
};

const startOf = ({ jobType, techPercent }: OpenedJobType): State => {
  const saved = { jobType, percent: techPercent };
  return {
    saved,
    unsure: NOTHING_UNSURE,
    typed: typedOf(saved),
    pick: startPick(techPercent),
    addKey: randomUUID(),
    isChecked: false,
    refused: {},
    failure: null,
    isOver: false,
  };
};

const personNow = () => {
  const now = sessionStore.state();
  return now.status === "signed_in" ? now.session.userId : null;
};

export function useJobTypeSheet({
  businessId,
  opened,
  list,
  onClose,
}: {
  businessId: string;
  opened: OpenedJobType;
  list: JobTypesList;
  onClose: () => void;
}) {
  const { canEdit } = list;
  const [state, setState] = useState(() => startOf(opened));
  const [stopCheck, setStopCheck] = useState<{ failure: JobTypeFailure | null } | null>(null);
  const [busy, setBusy] = useState(false);
  // Stops a second press before React shows `busy`.
  const isSending = useRef(false);
  const isOpen = useIsOpen();
  const reads = useQuery({
    queryKey: [...jobTypesKey(businessId), "sheet"],
    queryFn: () => readShareSheet({ call: api.call, businessId }),
  });
  const read = reads.data ?? { members: null, businessDefault: null };

  const { saved, typed, pick } = state;
  const { jobType } = saved;
  const update = (change: Partial<State>) => setState((now) => ({ ...now, ...change }));
  const change = (next: Partial<State>) => {
    if (!isSending.current) update({ ...next, refused: {} });
  };
  // Without `business.manage` only the share is theirs to send.
  const sent: TypedJobType = {
    ...(canEdit ? typed : typedOf(saved)),
    isOwnShare: pick.kind === "custom",
    percent: pick.kind === "custom" ? percentText(pick.percent) : "",
  };
  const lines = canEdit ? linesOf(sent) : {};

  /** One call at a time. `readAgain` and `refresh` stop once the person has left. */
  const once = async (
    work: (
      reads: Pick<JobTypesList, "readAgain" | "refresh"> & { isSamePerson: () => boolean },
    ) => Promise<void>,
  ) => {
    if (isSending.current) return;
    isSending.current = true;
    setBusy(true);
    const person = personNow();
    const isSamePerson = () => person !== null && personNow() === person;
    try {
      await work({
        readAgain: async () => (isOpen.current && isSamePerson() ? list.readAgain() : null),
        refresh: () => {
          if (isSamePerson()) list.refresh();
        },
        isSamePerson,
      });
    } finally {
      isSending.current = false;
      setBusy(false);
    }
  };

  const save = async () => {
    if (state.isOver || isSending.current) return;
    update({ isChecked: true, refused: {}, failure: null });
    if (Object.keys(lines).length > 0) return;
    await once(async ({ readAgain, refresh, isSamePerson }) => {
      const { end, wrote, ...now } = await saveJobType({
        api,
        businessId,
        addKey: state.addKey,
        saved,
        unsure: state.unsure,
        typed: sent,
        readAgain,
        isSamePerson,
      });
      update(now);
      // Failed: this or an earlier try may be saved all the same.
      if (wrote || end.kind !== "done") refresh();
      if (end.kind === "done") return onClose();
      if (end.kind === "lines") return update({ refused: end.lines });
      update({ failure: end.line, isOver: end.isOver === true });
    });
  };

  const stop = () =>
    once(async ({ readAgain, refresh }) => {
      if (!jobType) return;
      const end = await stopOffering(api, businessId, jobType, readAgain);
      refresh();
      if (end === "stopped") return onClose();
      if (end !== "changed") return setStopCheck({ failure: end });
      setStopCheck(null);
      update({ failure: "changed", isOver: true });
    });

  return {
    jobType,
    typed,
    busy,
    failure: state.failure,
    isOver: state.isOver,
    lines: { ...(state.isChecked ? lines : {}), ...state.refused },
    share: jobTypeShareSheet({ techPercent: saved.percent ?? null, ...read }, pick),
    type: (next: Partial<State["typed"]>) => change({ typed: { ...typed, ...next } }),
    choose: (next: JobTypePick) => change({ pick: next }),
    step: (by: 1 | -1) => change({ pick: stepPick(pick, by) }),
    save: () => void save(),
    // A save on its way can't be taken back.
    close: () => {
      if (!isSending.current) onClose();
    },
    stopCheck,
    askStop: () => {
      if (!isSending.current) setStopCheck({ failure: null });
    },
    keep: () => {
      if (!isSending.current) setStopCheck(null);
    },
    stop: () => void stop(),
  };
}
