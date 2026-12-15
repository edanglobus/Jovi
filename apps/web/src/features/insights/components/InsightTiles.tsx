import { t } from "../../../i18n";
import { cardStyle, StatCard, text } from "../../ui";
import type { InsightTile } from "../insights";

const row = { display: "flex", flexWrap: "wrap", gap: "var(--space-lg)" } as const;

/** The five number tiles of This month. */
export function InsightTiles({ tiles }: { tiles: InsightTile[] }) {
  return (
    <div style={row}>
      {tiles.map((tile) => (
        <StatCard key={tile.key} label={tile.label} value={tile.value} change={tile.change} />
      ))}
    </div>
  );
}

/** 07 Loading: five skeleton tiles under "Calculating revenue…". */
export function InsightTilesLoading() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <p role="status" style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
        {t("insights.loading")}
      </p>
      <div style={row}>
        {[0, 1, 2, 3, 4].map((index) => (
          <div
            key={index}
            data-skeleton="tile"
            style={{
              ...cardStyle,
              flex: "1 1 0",
              minInlineSize: 180,
              blockSize: 96,
              background: "var(--color-soft)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
