// The list with no customer at all (design/v4/empty-states/phone-customers.png, B561).
import { Button, EmptyRow, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useNewJobAction } from "../../new-job";

export function NoCustomers() {
  const newJob = useNewJobAction();
  // Nothing is the latest yet.
  const title = useIsNewLook() ? undefined : t("customers.lately");
  return (
    <GroupCard title={title}>
      <EmptyRow icon="users" title={t("customers.first")} body={t("customers.firstBody")}>
        {newJob ? (
          <Button icon="plus" size="md" onPress={newJob.onPress}>
            {newJob.label}
          </Button>
        ) : null}
      </EmptyRow>
      <OutlineRows rows={4} />
    </GroupCard>
  );
}
