// Me's Customers row, for someone with customer.view in any business (B507). Display only: the API
// decides.
import { GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { showCustomersButton } from "../customers";
import { customersRoute } from "../routes";

export function CustomersLink() {
  const router = useRouter();
  const signedIn = useSignedIn();
  if (!signedIn || !showCustomersButton(signedIn.businesses)) return null;
  return (
    <GroupCard>
      <ListRow title={t("customers.title")} onPress={() => router.push(customersRoute)} />
    </GroupCard>
  );
}
