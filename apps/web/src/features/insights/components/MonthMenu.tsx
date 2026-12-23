import { Button, Menu } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { monthName } from "../insights";

/** The month button and its menu: the months offered (newest first), the shown one marked. */
export function MonthMenu({
  shown,
  choices,
  open,
  onOpen,
  onPick,
}: {
  shown: string;
  choices: string[];
  open: boolean;
  onOpen: (open: boolean) => void;
  onPick: (month: string) => void;
}) {
  const name = monthName(shown);
  return (
    <Menu
      label={t("insights.month")}
      align="start"
      open={open}
      onOpenChange={onOpen}
      items={choices.map((month) => ({
        label: monthName(month),
        checked: month === shown,
        onSelect: () => onPick(month),
      }))}
      trigger={
        <Button variant="secondary" icon="calendar" aria-label={`${t("insights.month")}: ${name}`}>
          {name}
        </Button>
      }
    />
  );
}
