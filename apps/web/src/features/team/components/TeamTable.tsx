import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { type Column, muted, Pill, Table, tableCard, text } from "../../ui";
import type { TeamRow } from "../team";

const nowrap: CSSProperties = { whiteSpace: "nowrap" };

const columns: Column<TeamRow & { id: string }>[] = [
  {
    key: "person",
    header: t("team.column.person"),
    cell: (row) => (
      <>
        <span style={{ display: "block" }}>{row.name}</span>
        {/* A nameless member shows by phone once, in the name's place. */}
        {row.name === row.phone ? null : (
          <>
            {" "}
            <span style={{ ...muted, ...nowrap, display: "block" }}>{row.phone}</span>
          </>
        )}
      </>
    ),
  },
  { key: "role", header: t("team.column.role"), cell: (row) => row.role },
  { key: "takesJobs", header: t("team.column.takesJobs"), cell: (row) => row.takesJobs },
  {
    key: "share",
    header: t("team.column.share"),
    cell: (row) => <span style={nowrap}>{row.share}</span>,
  },
  {
    key: "status",
    header: t("team.column.status"),
    cell: (row) => <Pill label={row.status} tone={row.tone} />,
  },
  {
    key: "sent",
    header: t("team.column.sent"),
    cell: (row) => <span style={nowrap}>{row.sent ?? ""}</span>,
  },
];

/**
 * Members, then pending invites (design Team & roles). A tech's row opens the member drawer
 * (B245); rows of those who manage and invites are read only.
 */
export function TeamTable({
  rows,
  firstTech,
  openId,
  onOpen,
}: {
  rows: TeamRow[];
  firstTech: boolean;
  openId?: string;
  onOpen: (userId: string) => void;
}) {
  return (
    <section style={tableCard}>
      {/* Beside an open panel the columns may not fit: they scroll, none is cut off (until B348). */}
      <div style={{ overflowX: "auto" }}>
        <Table
          columns={columns}
          rows={rows.map((row) => ({ ...row, id: row.key }))}
          selectedId={openId}
          onSelect={onOpen}
          canSelect={(row) => row.opens}
        />
      </div>
      <p
        style={{
          ...text("footnote"),
          margin: 0,
          padding: "var(--space-md) var(--space-lg)",
          color: "var(--color-ink-muted)",
        }}
      >
        {firstTech ? t("team.firstTech") : t("team.note")}
      </p>
    </section>
  );
}
