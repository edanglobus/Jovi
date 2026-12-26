// The panel of Settings, Job types (B475): one job type open for typing, or a new one; one save at a
// time; and Stop offering. The save is `features/ui`'s job-type-save.ts.
import type { JobType } from "@jovi/shared";
import { useRef, useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import {
  type JobTypeLines,
  type JobTypeSaveResult,
  NOTHING_UNSURE,
  percentText,
  type SavedJobType,
  saveJobType,
  stopOffering,
  type TypedJobType,
  type Unsure,
} from "../../ui";
import { linesOf, typedOf } from "../job-types";
import type { JobTypesReads } from "./use-job-types";

type Panel = {
  /** New for each opening, so nothing typed before stays. */
  id: string;
  saved: SavedJobType;
  unsure: Unsure;
  typed: TypedJobType;
  addKey: string;
  startsAtPrice: boolean;
  /** The fields show their lines from the first Save on. */
  isChecked: boolean;
  /** Lines from the API's answer, until the next change. */
  refused: JobTypeLines;
  failure: TextKey | null;
  /** Save can't help any more. */
  isOver: boolean;
  /** Its row is gone, so the focus can't go back there. */
  isStopped: boolean;
};

const panelOf = (saved: SavedJobType, startsAtPrice = false): Panel => ({
  id: crypto.randomUUID(),
  saved,
  unsure: NOTHING_UNSURE,
  typed: typedOf(saved),
  addKey: crypto.randomUUID(),
  startsAtPrice,
  isChecked: false,
  refused: {},
  failure: null,
  isOver: false,
  isStopped: false,
});

/** As if the share was not read yet. */
const withoutShare = (panel: Panel): Panel => ({
  ...panel,
  saved: { ...panel.saved, percent: undefined },
  typed: { ...panel.typed, isOwnShare: false, percent: "" },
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

  // Refused: its copies go too (B700), set during render so none is drawn.
  if (reads.isRefused && panel) {
    setPanel(null);
    setOpen(false);
    setStopCheck(null);
  } else if (reads.areSharesRefused && panel?.saved.jobType && panel.saved.percent !== undefined) {
    setPanel(withoutShare(panel));
  }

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

  /** What the API holds now, as far as we know. */
  const keep = ({ end, saved, unsure, wrote }: JobTypeSaveResult) => {
    update({ saved, unsure });
    if (wrote) reads.keepSaved(saved);
    // Failed: this or an earlier try may be in the list all the same.
    else if (end.kind !== "done") reads.refresh();
    if (unsure.share && saved.jobType) reads.forgetShare(saved.jobType);
  };

  const save = async () => {
    if (!panel || panel.isOver || sending.current) return;
    update({ isChecked: true, refused: {}, failure: null });
    if (Object.keys(linesOf(panel.typed)).length > 0) return;
    await once(async () => {
      const result = await saveJobType({
        ...panel,
        api: getApi(),
        businessId,
        readAgain: reads.readAgain,
      });
      keep(result);
      const { end } = result;
      if (end.kind === "done") return setOpen(false);
      if (end.kind === "lines") return update({ refused: end.lines });
      update({ failure: end.line, isOver: end.isOver === true });
    });
  };

  const stop = () =>
    once(async () => {
      const jobType = panel?.saved.jobType;
      if (!jobType) return;
      const end = await stopOffering(getApi(), businessId, jobType, reads.readAgain);
      if (end !== "stopped" && end !== "changed") return setStopCheck({ failure: end });
      setStopCheck(null);
      if (end === "changed") {
        return update({ failure: "settings.jobTypes.changed", isOver: true });
      }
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
    change: (change: Partial<TypedJobType>) => {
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
