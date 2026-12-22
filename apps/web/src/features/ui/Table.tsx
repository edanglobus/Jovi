import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { text } from "./styles";

// Wide tables replace the phone's lists (ADR 0016, Figma table row State=Header|Default|Selected).
export type Column<Row> = { key: string; header: string; cell: (row: Row) => ReactNode };
export type TableRowState = "header" | "default" | "selected";

const cellStyle = (state: TableRowState): CSSProperties => ({
  ...text(state === "header" ? "caption" : "subhead"),
  padding: "var(--space-md) var(--space-lg)",
  textAlign: "start",
  color: state === "header" ? "var(--color-ink-muted)" : "var(--color-ink)",
  borderBlockEnd: "1px solid var(--color-separator)",
});

export function TableRow<Row extends { id: string }>({
  row,
  columns,
  selected = false,
  onSelect,
}: {
  row: Row;
  columns: Column<Row>[];
  /** Only matters with onSelect; read-only rows leave it out. */
  selected?: boolean;
  /** Left out: the row is read-only (not focusable, no click). */
  onSelect?: (id: string) => void;
}) {
  const state: TableRowState = selected ? "selected" : "default";
  if (!onSelect) {
    return (
      <tr style={{ background: "var(--color-surface)" }}>
        {columns.map((column) => (
          <td key={column.key} data-label={column.header} style={cellStyle(state)}>
            {column.cell(row)}
          </td>
        ))}
      </tr>
    );
  }
  const onKeyDown = (event: Pick<KeyboardEvent, "key" | "preventDefault">) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    onSelect(row.id);
  };
  return (
    <tr
      aria-selected={selected}
      tabIndex={0}
      onClick={() => onSelect(row.id)}
      onKeyDown={onKeyDown}
      style={{
        cursor: "pointer",
        background: selected ? "var(--color-accent-soft)" : "var(--color-surface)",
      }}
    >
      {columns.map((column) => (
        <td key={column.key} data-label={column.header} style={cellStyle(state)}>
          {column.cell(row)}
        </td>
      ))}
    </tr>
  );
}

/**
 * A header row and one row per item; with onSelect, a click or Enter on a row selects it.
 * On a phone each row is a block, one labeled line per column (`ui.css`, B416).
 * `canSelect` leaves some rows read only (Team: those who manage and invites).
 */
export function Table<Row extends { id: string }>({
  columns,
  rows,
  selectedId,
  onSelect,
  canSelect,
}: {
  columns: Column<Row>[];
  rows: Row[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  canSelect?: (row: Row) => boolean;
}) {
  return (
    <table
      data-phone-rows=""
      style={{
        inlineSize: "100%",
        borderCollapse: "collapse",
        background: "var(--color-surface)",
        borderRadius: "var(--radius-md)",
        overflow: "hidden",
      }}
    >
      <thead>
        <tr style={{ background: "var(--color-background)" }}>
          {columns.map((column) => (
            <th key={column.key} scope="col" style={cellStyle("header")}>
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <TableRow
            key={row.id}
            row={row}
            columns={columns}
            selected={row.id === selectedId}
            onSelect={canSelect && !canSelect(row) ? undefined : onSelect}
          />
        ))}
      </tbody>
    </table>
  );
}
