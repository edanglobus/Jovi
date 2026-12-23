import type { GooglePlace } from "@jovi/shared";
import { RowValue } from "./SettingRow";

/** One Google place as a radio card (design: name over address, the picked one blue). */
export function PlaceCard({
  place,
  picked,
  busy,
  group,
  onPick,
}: {
  place: GooglePlace;
  picked: boolean;
  /** A save is on its way: a pick does nothing. */
  busy: boolean;
  group: string;
  onPick: () => void;
}) {
  return (
    <label className="settings-place">
      <input
        type="radio"
        name={group}
        checked={picked}
        // Not `disabled`: that would drop the focus when Enter on the card saves.
        aria-disabled={busy || undefined}
        onChange={onPick}
      />
      <span>
        <RowValue value={place.name} note={place.address ?? undefined} />
      </span>
    </label>
  );
}
