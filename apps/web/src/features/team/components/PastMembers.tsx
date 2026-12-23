import type { PastMember } from "@jovi/shared";
import { ChartCardHead, DataTable, type DataTableColumn, DataTableText } from "@jovi/ui/web";
import { useMemo } from "react";
import { t } from "../../../i18n";
import type { PastMembersView } from "../hooks/use-past-members";
import { firstName } from "../member";
import { type PastMemberRow, pastMemberRow } from "../past-members";
import { EraseDialog } from "./EraseDialog";

const Person = ({ row }: { row: PastMemberRow }) => (
  <DataTableText top={row.name} {...(row.phone !== null && { bottom: row.phone })} />
);

// Left and What stays go on two lines when there is no room, so the button stays in view.
const columns: DataTableColumn<PastMemberRow>[] = [
  {
    id: "person",
    header: t("team.past.column.person"),
    width: 220,
    minWidth: 140,
    cell: (row) => <Person row={row} />,
  },
  {
    id: "left",
    header: t("team.past.column.left"),
    width: 190,
    cell: (row) => row.leftOn,
  },
  {
    id: "stays",
    header: t("team.past.column.stays"),
    width: 190,
    cell: (row) => row.stays,
  },
];

/**
 * Techs who left on their own, under the team (B305). Erase data opens the B282 confirm; erased
 * rows show "Removed person" and no button.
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
  const rows = useMemo(
    () => members.map((member) => pastMemberRow(member, timeZone)),
    [members, timeZone],
  );
  const eraseButton = (row: PastMemberRow) => {
    const member = members.find((one) => one.userId === row.key);
    if (row.erased || !member) return null;
    return {
      label: t("team.past.erase"),
      name: t("team.erase.button", { name: firstName(member) }),
      onSelect: () => view.onErase(member),
    };
  };
  return (
    <>
      <DataTable
        label={t("team.past.title")}
        header={<ChartCardHead title={t("team.past.title")} line={t("team.past.sub")} />}
        columns={columns}
        rows={rows}
        rowId={(row) => row.key}
        rowAction={{ columnLabel: t("team.past.erase"), forRow: eraseButton }}
        card={(row) => ({
          start: <Person row={row} />,
          note: t("team.past.cardLine", { date: row.leftOn, stays: row.stays }),
        })}
      />
      {view.erasing ? (
        <EraseDialog
          name={view.erasing.name}
          busy={view.busy}
          failed={view.failed}
          returnTo={view.returnTo}
          onKeep={view.onKeep}
          onConfirm={view.onConfirm}
        />
      ) : null}
    </>
  );
}
