// The panel of Settings, Job types (B475): one job type open for typing, or a new one; one save at a
// time; and Stop offering. The steps are in ../job-types.ts.
import type { JobType } from "@jovi/shared";
import { useRef, useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { percentText } from "../../ui";
import {
  type Lines,
  linesOf,
  type Saved,
  saveJobType,
  stopOffering,
  type Typed,
  typedOf,
} from "../job-types";
import type { JobTypesReads } from "./use-job-types";

type Panel = {
  /** New for each opening, so nothing typed before stays. */
  id: string;
  saved: Saved;
  typed: Typed;
  addKey: string;
  startsAtPrice: boolean;
  /** The fields show their lines from the first Save on. */
  isChecked: boolean;
  /** Lines from the API's answer, until the next change. */
  refused: Lines;
  failure: TextKey | null;
  /** Save can't help any more. */
  isOver: boolean;
  /** Its row is gone, so the focus can't go back there. */
  isStopped: boolean;
};

const panelOf = (saved: Saved, startsAtPrice = false): Panel => ({
  id: crypto.randomUUID(),
  saved,
  typed: typedOf(saved),
  addKey: crypto.randomUUID(),
  startsAtPrice,
  isChecked: false,
  refused: {},
  failure: null,
  isOver: false,
  isStopped: false,
});

type StopCheck = { failure: TextKey | null };

export function useJobTypePanel(businessId: string, seesShare: boolean, reads: JobTypesReads) {
  // Kept after closing: the panel slides out with its words.
  const [panel, setPanel] = useState<Panel | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [stopCheck, setStopCheck] = useState<StopCheck | null>(null);
  const [busy, setBusy] = useState(false);
  // A ref: a second press can come before React draws the first.
  const sending = useRef(false);

  const update = (change: Partial<Panel>) => setPanel((now) => now && { ...now, ...change });

  const percentNow = (jobType: JobType): number | null | undefined => {
    if (!seesShare) return undefined;
    const share = reads.shareOf(jobType);
    if (share.kind === "own") return share.percent;
    return share.kind === "default" ? null : undefined;
  };

  // The share came after the panel opened: it starts from it. A later read never changes the choice.
  if (isOpen && panel?.saved.jobType && panel.saved.percent === undefined) {
    const percent = percentNow(panel.saved.jobType);
    if (percent !== undefined) {
      update({
        saved: { ...panel.saved, percent },
        typed: {
          ...panel.typed,
          isOwnShare: percent !== null,
          percent: percentText(percent),
        },
      });
    }
  }

  const show = (next: Panel) => {
    setPanel(next);
    setStopCheck(null);
    setOpen(true);
  };

  const once = async (work: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const save = async () => {
    if (!panel || panel.isOver || sending.current) return;
    update({ isChecked: true, refused: {}, failure: null });
    if (Object.keys(linesOf(panel.typed)).length > 0) return;
    await once(async () => {
      const { end, saved, wrote } = await saveJobType({
        ...panel,
        api: getApi(),
        businessId,
        readAgain: reads.readAgain,
      });
      if (wrote) {
        update({ saved });
        reads.keepSaved(saved);
      }
      if (end.kind === "done") return setOpen(false);
      if (end.kind === "lines") return update({ refused: end.lines });
      update({ failure: end.line, isOver: end.isOver === true });
      // The first try is in the list, or may be.
      if (!wrote && (end.isOver || end.line === "settings.network")) reads.refresh();
    });
  };

  const stop = () =>
    once(async () => {
      const jobType = panel?.saved.jobType;
      if (!jobType) return;
      const end = await stopOffering(getApi(), businessId, jobType, reads.readAgain);
      if (end !== "stopped" && end !== "changed") return setStopCheck({ failure: end });
      setStopCheck(null);
      if (end === "changed") return update({ failure: "settings.jobTypes.changed" });
      update({ isStopped: true });
      setOpen(false);
      reads.drop(jobType);
    });

  return {
    isOpen,
    busy,
    panel,
    lines: panel ? { ...(panel.isChecked ? linesOf(panel.typed) : {}), ...panel.refused } : {},
    add: () => show(panelOf({ jobType: null, percent: seesShare ? null : undefined })),
    open: (jobType: JobType, startsAtPrice = false) =>
      show(panelOf({ jobType, percent: percentNow(jobType) }, startsAtPrice)),
    // A save on its way can't be taken back.
    close: () => {
      if (!sending.current) setOpen(false);
    },
    change: (change: Partial<Typed>) => {
      if (panel && !sending.current) {
        update({ typed: { ...panel.typed, ...change }, refused: {} });
      }
    },
    /** Starts at the saved percent, else at the default. */
    pickOwnShare: () => {
      if (!panel || sending.current) return;
      const { percent } = panel.typed;
      update({
        typed: {
          ...panel.typed,
          isOwnShare: true,
          percent: percent === "" ? percentText(reads.defaultPercent ?? null) : percent,
        },
      });
    },
    save,
    stopCheck,
    askStop: () => {
      if (!sending.current) setStopCheck({ failure: null });
    },
    keep: () => {
      if (!sending.current) setStopCheck(null);
    },
    stop,
  } as const;
}
export type JobTypePanelState = ReturnType<typeof useJobTypePanel>;
