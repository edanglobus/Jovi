import type { LedgerEntry } from "@jovi/shared";
import { muted, text } from "../../ui";
import { lineOf } from "../money";

/** Ledger lines worded and signed as the tech sees them (v0-acceptance F5 "same lines"). */
export function LineList({
  entries,
  timeZone,
}: {
  entries: (LedgerEntry & { jobTypeName?: string | null })[];
  timeZone: string;
}) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {entries.map((entry) => {
        const line = lineOf(entry, timeZone);
        return (
          <li
            key={entry.id}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "var(--space-md)",
              paddingBlock: "var(--space-md)",
              borderBlockEnd: "1px solid var(--color-separator)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", minInlineSize: 0 }}>
              <span style={{ ...text("body"), color: "var(--color-ink)" }}>{line.title}</span>
              <span style={muted}>{line.detail}</span>
            </div>
            <span style={{ ...text("body"), whiteSpace: "nowrap", color: "var(--color-ink)" }}>
              {line.amount}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
