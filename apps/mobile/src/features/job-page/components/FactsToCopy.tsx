// The facts of an open job, where and who to call last, and one press that copies all of it (B902, B903).
import { Button, type FactRow, FactRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { useContactFacts } from "../hooks/use-contact-facts";

type Props = { rows: readonly FactRow[] } & Parameters<typeof useContactFacts>[0];

export function FactsToCopy({ rows, ...who }: Props) {
  const { rows: contact, copyAll } = useContactFacts(who);
  return (
    <>
      <FactRows rows={[...rows, ...contact]} />
      {copyAll ? (
        <Button
          variant="tertiary"
          size="sm"
          icon={copyAll.isDone ? "check" : "copy"}
          aria-label={t("copy.allSpoken")}
          onPress={copyAll.onPress}
        >
          {copyAll.label}
        </Button>
      ) : null}
    </>
  );
}
