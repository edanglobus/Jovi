// Settings, the Business tab (B295): one Business details button. The rest of Settings (job types,
// team access, log in) comes with its own design.
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { Button, firstBusinessWith } from "../../ui";
import { BusinessDetailsDrawer } from "../components/BusinessDetailsDrawer";
import { SettingsHeader } from "../components/SettingsHeader";

export function SettingsPage() {
  const businessId = firstBusinessWith(useBusinesses(), ["business.manage"]);
  const [open, setOpen] = useState(false);
  return (
    <>
      <SettingsHeader picked="business" />
      {businessId ? (
        <Button variant="ghost" onPress={() => setOpen(true)}>
          {t("settings.businessDetails")}
        </Button>
      ) : null}
      {businessId && open ? (
        <BusinessDetailsDrawer businessId={businessId} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
