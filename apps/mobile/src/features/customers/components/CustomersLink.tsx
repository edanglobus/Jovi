// The "Customers" button on the Jobs tab, for someone with customer.view in any business (B25).
// Display only: the API decides.
import { LegacyButton as Button } from "@jovi/ui";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { showCustomersButton } from "../customers";

export function CustomersLink({ onOpen }: { onOpen: () => void }) {
  const signedIn = useSignedIn();
  if (!signedIn || !showCustomersButton(signedIn.businesses)) return null;
  return <Button variant="tinted" label={t("customers.open")} onPress={onOpen} />;
}
