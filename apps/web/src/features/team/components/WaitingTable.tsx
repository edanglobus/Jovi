// Invites not joined yet, in their own table over the team (B479,
// design/v4/invite-tech/web-invite-ready.png). A row opens that invite; nothing is sent from here.
import type { PendingInvite } from "@jovi/shared";
import { DataTable, type DataTableColumn, DataTableText, TextLink } from "@jovi/ui/web";
import { useMemo } from "react";
import { t } from "../../../i18n";
import { type WaitingRow, waitingRows } from "../team";

export function WaitingTable({
  invites,
  now,
  openId,
  onOpen,
  isNewLook = false,
}: {
  invites: PendingInvite[];
  now: Date;
  openId: string | undefined;
  onOpen: (invite: PendingInvite) => void;
  /** Its name stands over the rows, not on the first column. */
  isNewLook?: boolean;
}) {
  const rows = useMemo(() => waitingRows(invites, now), [invites, now]);
  const list = isNewLook
    ? {
        groups: [
          { id: "waiting", title: t("team.waiting.title"), titleStep: "waiting" as const, rows },
        ],
      }
    : { rows };
  const link = (row: WaitingRow) =>
    row.daysLeft === null ? (
      <TextLink onClick={() => onOpen(row.invite)}>{t("team.waiting.sendAgain")}</TextLink>
    ) : (
      <DataTableText top={row.daysLeft} />
    );
  const columns: DataTableColumn<WaitingRow>[] = [
    {
      id: "person",
      header: t(isNewLook ? "team.column.name" : "team.waiting.title"),
      cell: (row) => <DataTableText top={row.invite.name} bottom={row.contact} />,
      width: 260,
      minWidth: 160,
    },
    { id: "share", header: t("team.waiting.share"), cell: (row) => row.share, width: 90 },
    { id: "sentBy", header: t("team.waiting.sentBy"), cell: (row) => row.sentBy, width: 150 },
    { id: "link", header: t("team.way.link"), align: "end", cell: link, width: 130 },
  ];
  return (
    <DataTable
      label={t("team.waiting.title")}
      columns={columns}
      {...list}
      rowId={(row) => row.invite.id}
      rowOpen={{
        label: (row) => t("team.waiting.open", { name: row.invite.name }),
        onOpen: (row) => onOpen(row.invite),
        openId,
      }}
      card={(row) => ({
        start: <DataTableText top={row.invite.name} bottom={row.contact} />,
        end: link(row),
        note: t("team.waiting.facts", { share: row.share, way: row.sentBy }),
      })}
    />
  );
}
