import type { PastMember } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, type Column, muted, OverPanel, Table, tableCard, text } from "../../ui";
import type { PastMembersView } from "../hooks/use-past-members";
import { type PastMemberRow, pastMemberRow } from "../past-members";
import { EraseDialog } from "./EraseDialog";

const nowrap: CSSProperties = { whiteSpace: "nowrap" };

type Row = PastMemberRow & { id: string };

/**
 * Team / Team / Past members (design 254:13008): techs who left on their own, under the team.
 * Erase data opens the B282 confirm; erased rows show "Removed person" and no button.
 */
export function PastMembers({
  members,
  timeZone,
  view,
}: {
  members: PastMember[];
  timeZone: string;
  view: PastMembersView;
}) {
  const byId = new Map(members.map((member) => [member.userId, member]));
  const columns: Column<Row>[] = [
    {
      key: "person",
      header: t("team.past.column.person"),
      cell: (row) => (
        <>
          <span style={{ display: "block" }}>{row.name}</span>
          {row.phone === null ? null : (
            <>
              {" "}
              <span style={{ ...muted, ...nowrap, display: "block" }}>{row.phone}</span>
            </>
          )}
        </>
      ),
    },
    { key: "left", header: t("team.past.column.left"), cell: (row) => row.leftOn },
    {
      key: "stays",
      header: t("team.past.column.stays"),
      cell: (row) => <span style={nowrap}>{row.stays}</span>,
    },
    {
      key: "action",
      header: "",
      cell: (row) => {
        const member = byId.get(row.key);
        if (row.erased || !member) return <span style={muted}>{t("team.past.erased")}</span>;
        return (
          <Button variant="danger" onPress={() => view.onErase(member)}>
            {t("team.past.erase")}
          </Button>
        );
      },
    },
  ];
  return (
    <section style={{ ...tableCard, marginBlockStart: "var(--space-lg)" }}>
      <div style={{ padding: "var(--space-md) var(--space-lg)" }}>
        <h2 style={{ ...text("headline"), margin: 0 }}>{t("team.past.title")}</h2>
        <p style={{ ...text("subhead"), ...muted, margin: 0 }}>{t("team.past.sub")}</p>
      </div>
      <Table
        columns={columns}
        rows={members.map((member) => ({ ...pastMemberRow(member, timeZone), id: member.userId }))}
      />
      {view.erasing ? (
        <OverPanel>
          <EraseDialog
            name={view.erasing.name}
            busy={view.busy}
            failed={view.failed}
            onKeep={view.onKeep}
            onConfirm={view.onConfirm}
          />
        </OverPanel>
      ) : null}
    </section>
  );
}
