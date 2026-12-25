import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";

/** Close job on a row of Today; its name has the row's title, as rows repeat the button. */
export function CloseButton({ title, onClick }: { title: string; onClick: () => void }) {
  const button = t("dashboard.closeJob");
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={t("dashboard.needsYou.buttonFor", { button, title })}
      onClick={onClick}
    >
      {button}
    </Button>
  );
}
