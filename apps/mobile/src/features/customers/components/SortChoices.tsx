import { type CustomerOrder, customerOrders } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";

export const SortChoices = ({
  order,
  onOrder,
}: {
  order: CustomerOrder;
  onOrder: (next: CustomerOrder) => void;
}) => (
  <GroupCard>
    {customerOrders.map((one) => (
      <ListRow
        key={one}
        title={t(`customers.order.${one}`)}
        picked={order === one}
        onPress={() => onOrder(one)}
      />
    ))}
  </GroupCard>
);
