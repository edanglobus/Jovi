// The list with no customer at all (design/v4/empty-states/phone-customers.png, B561).
import { Button, EmptyRow, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { ThingCard } from "../../brand";
import { useNewJobAction } from "../../new-job";

export function NoCustomers() {
  const newJob = useNewJobAction();
  const isNewLook = useIsNewLook();
  if (isNewLook) {
    return (
      <ThingCard thing="customers" title={t("customers.first")} body={t("customers.firstBody")}>
        {newJob ? (
          <Button icon="plus" onPress={newJob.onPress}>
            {t(newJob.creates ? "newJob.title" : "addJob.title")}
          </Button>
        ) : null}
      </ThingCard>
    );
  }
  return (
    <GroupCard title={t("customers.lately")}>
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
