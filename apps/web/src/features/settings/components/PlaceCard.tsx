import type { GooglePlace } from "@jovi/shared";
import { RowValue } from "./SettingRow";

/** One Google place as a radio card (design: name over address, the picked one blue). */
export function PlaceCard({
  place,
  picked,
  group,
  onPick,
}: {
  place: GooglePlace;
  picked: boolean;
  group: string;
  onPick: () => void;
}) {
  return (
    <label className="settings-place">
      <input type="radio" name={group} checked={picked} onChange={onPick} />
      <span>
        <RowValue value={place.name} note={place.address ?? undefined} />
      </span>
    </label>
  );
}
