import type { GooglePlace } from "@jovi/shared";
import { text } from "../../ui";

/** One Google place as a radio card (design: name over address, the picked one accent). */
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
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-md)",
        padding: "var(--space-md) var(--space-lg)",
        borderRadius: "var(--radius-md)",
        border: `1px solid ${picked ? "var(--color-accent)" : "var(--color-separator)"}`,
        background: picked ? "var(--color-accent-soft)" : "var(--color-soft)",
        cursor: "pointer",
      }}
    >
      <input
        type="radio"
        name={group}
        checked={picked}
        onChange={onPick}
        style={{ accentColor: "var(--color-accent)" }}
      />
      <span style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ ...text("headline"), color: "var(--color-ink)" }}>{place.name}</span>
        {place.address ? (
          <span style={{ ...text("footnote"), color: "var(--color-ink-muted)" }}>
            {place.address}
          </span>
        ) : null}
      </span>
    </label>
  );
}
