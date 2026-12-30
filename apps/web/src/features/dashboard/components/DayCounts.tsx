// The day's jobs by step, over the lists (B904): one bar; in a phone's window the phone app's four tiles and
// the day's money (B951). A press shows only those jobs, a second press all again.
import { type DayStep, type DayTileId, dayNumbers, dayTileSteps, dayTiles } from "@jovi/shared";
import { DayNumbers, DayTiles, StepBar } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { barParts, type DayOfBoard, isAllDone } from "../day-look";

/** Which steps show alone now; null: all. */
export function usePickedSteps({ day }: DayOfBoard, isPhone: boolean) {
  const [step, setStep] = useState<DayStep | null>(null);
  const [tile, setTile] = useState<DayTileId | null>(null);
  const only = day.steps.some((one) => one.step === step) ? step : null;
  // Its last job moved on: all steps show again, also once a new job comes to it.
  if (step !== only) setStep(only);
  // A quiet day has no tiles, so nothing could undo the press.
  if (tile !== null && day.isQuiet) setTile(null);
  const toggle =
    <T,>(id: T) =>
    (before: T | null) =>
      before === id ? null : id;
  return {
    steps: isPhone ? tile && dayTileSteps(tile) : only && [only],
    /** By what shows, so a step opened alone starts with all of its jobs. */
    key: (isPhone ? tile : only) ?? "",
    only,
    tile,
    onStep: (id: DayStep) => setStep(toggle(id)),
    onTile: (id: DayTileId) => setTile(toggle(id)),
  };
}

type Picked = ReturnType<typeof usePickedSteps>;

export function DayBar({ of, picked }: { of: DayOfBoard; picked: Picked }) {
  // Only jobs of later or earlier days: nothing of today to count.
  if (of.day.steps.length === 0 && of.day.now.kind !== "noJobs") return null;
  return (
    <div className="today-bar">
      <StepBar
        label={t("day.tiles")}
        parts={barParts(of, picked.only)}
        isDone={isAllDone(of)}
        onPress={(id) => picked.onStep(id as DayStep)}
      />
    </div>
  );
}

export function PhoneCounts({ of, picked }: { of: DayOfBoard; picked: Picked }) {
  const { board, day } = of;
  const hasDay = board.totals.jobs > 0 || day.steps.length > 0;
  if (!hasDay) return null;
  return (
    <div className="today-counts">
      {day.isQuiet ? null : (
        <DayTiles
          label={t("day.tiles")}
          tiles={dayTiles(day, picked.tile, { t })}
          onPress={picked.onTile}
        />
      )}
      <DayNumbers items={dayNumbers(board, { t })} />
    </div>
  );
}
