// Several jobs chosen in the list (B927, design/v4/servlex-look 27): the bar that gives or cancels them all.
import { ChosenBar } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { GiveTo } from "../hooks/use-give-job";
import type { ListRow } from "../list-look";

export function ChosenJobs({
  chosen,
  techs,
  me,
  canCancel,
  onGive,
  onCancel,
  onClear,
}: {
  chosen: readonly ListRow[];
  techs: readonly GiveTo[];
  me: string | null;
  canCancel: boolean;
  onGive: (rows: readonly ListRow[], to: GiveTo) => void;
  onCancel: () => void;
  onClear: () => void;
}) {
  const count = chosen.length;
  // A job whose tech is there already goes to nobody.
  const movable = chosen.filter(({ canGive }) => canGive);
  // "I'll take it" is last in every list of who can go.
  const people = [...techs.filter(({ id }) => id !== me), ...techs.filter(({ id }) => id === me)];
  const give = {
    label:
      movable.length === count
        ? t("jobs.choose.give")
        : t("jobs.choose.giveSome", { count: movable.length }),
    icon: "user" as const,
    items: people.map((one) => ({
      label: one.id === me ? t("jobs.give.takeIt") : one.name,
      onSelect: () => onGive(movable, one),
    })),
  };
  const cancel = { label: t("jobs.choose.cancel"), icon: "x" as const, onPress: onCancel };
  return (
    <ChosenBar
      label={t("jobs.choose.bar")}
      count={t("jobs.choose.count", { count })}
      actions={[
        ...(movable.length > 0 && people.length > 0 ? [give] : []),
        ...(canCancel ? [cancel] : []),
      ]}
      clear={{ label: t("jobs.choose.clear"), onPress: onClear }}
    />
  );
}
