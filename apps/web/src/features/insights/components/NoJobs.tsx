import { Button, EmptyState as EmptyCard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { objects } from "../../brand";
import { EmptyState } from "../../ui";

/** No job was closed in the month that is picked; `onChange` picks another. */
export function NoJobs({ onChange }: { onChange: () => void }) {
  const words = { title: t("insights.empty"), body: t("insights.emptyBody") };
  const label = t("insights.changeRange");
  if (!useIsNewLook())
    return <EmptyState icon="chart" {...words} action={{ label, onPress: onChange }} />;
  return (
    <EmptyCard {...words} object={objects.insights}>
      <Button variant="secondary" onClick={onChange}>
        {label}
      </Button>
    </EmptyCard>
  );
}
