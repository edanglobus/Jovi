// The right button's menu over the list of jobs (B942, design/v4/servlex-look 27): what the line itself, or the open job,
// does too.
import { ContextMenu, type LineBox, type MenuItem } from "@jovi/ui/web";
import { type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import { jobRowId } from "../hooks/use-focus-on-moved";
import type { ListRow } from "../list-look";

export interface JobMenuProps {
  rows: readonly ListRow[];
  worksAlone: boolean;
  /** Who is being saved: its tech can't change now. */
  sending: { has: (jobId: string) => boolean };
  boxOf: (row: ListRow) => LineBox | null | undefined;
  isCancelable: (row: ListRow) => boolean;
  onOpen: (jobId: string) => void;
  onMarkPaid: (row: ListRow) => void;
  onCopyAddress: (address: string) => void;
  onCancel: (row: ListRow) => void;
}

/** The line's own button for its tech: it reads who is free when it opens. */
const pressTech = (jobId: string) => {
  // After this menu is gone: two menus don't stand open together.
  requestAnimationFrame(() =>
    document
      .getElementById(jobRowId(jobId))
      ?.querySelector<HTMLElement>("[data-who] button")
      ?.click(),
  );
};

const giveWords = ({ tech }: ListRow, worksAlone: boolean) =>
  worksAlone ? t("day.take") : t(tech ? "jobs.menu.changeTech" : "jobs.give.assign");

/** What can be done with a job of the list, behind the right button and the three dots of its line (B1027). */
export function menuOf(
  row: ListRow,
  props: Omit<JobMenuProps, "rows">,
  hasBox: boolean,
): MenuItem[] {
  const { job, canGive } = row;
  const { address } = job;
  const box = hasBox ? props.boxOf(row) : null;
  const can = (isShown: boolean, item: MenuItem) => (isShown ? [item] : []);
  return [
    { label: t("jobs.menu.open"), icon: "briefcase", onSelect: () => props.onOpen(job.id) },
    ...can(canGive && !props.sending.has(job.id), {
      label: giveWords(row, props.worksAlone),
      icon: "user",
      onSelect: () => pressTech(job.id),
    }),
    ...can(row.canMarkPaid, {
      label: t("jobs.button.markPaid"),
      icon: "wallet",
      onSelect: () => props.onMarkPaid(row),
    }),
    ...(address
      ? [
          {
            label: t("jobs.copy.address"),
            icon: "copy" as const,
            onSelect: () => props.onCopyAddress(address),
          },
        ]
      : []),
    ...(box && !box.isOn
      ? [
          {
            label: t("jobs.menu.choose"),
            icon: "check" as const,
            onSelect: () => box.onChange(true),
          },
        ]
      : []),
    ...can(props.isCancelable(row), {
      label: t("jobs.menu.cancel"),
      icon: "x",
      destructive: true,
      isApart: true,
      onSelect: () => props.onCancel(row),
    }),
  ];
}

export function JobMenu({ children, ...props }: JobMenuProps & { children: ReactElement }) {
  // The row itself: it can leave the list while its menu is open.
  const [asked, setAsked] = useState<{ row: ListRow; hasBox: boolean } | null>(null);
  const row = props.rows.find(({ job }) => job.id === asked?.row.job.id) ?? asked?.row;
  return (
    <ContextMenu
      label={t("jobs.menu.label", { name: row?.title ?? "" })}
      items={row ? menuOf(row, props, asked?.hasBox ?? false) : []}
      onAsk={(pressed) => {
        const line = pressed.closest("li");
        const pressedRow = props.rows.find(({ job }) => jobRowId(job.id) === line?.id);
        if (!line || !pressedRow) return null;
        // A narrow list has no boxes, so nothing to see or let go what is chosen with.
        const box = line.querySelector("[data-box]");
        const hasBox = box !== null && getComputedStyle(box).display !== "none";
        setAsked({ row: pressedRow, hasBox });
        return line.querySelector<HTMLElement>('button:not([role="checkbox"])');
      }}
    >
      {children}
    </ContextMenu>
  );
}
