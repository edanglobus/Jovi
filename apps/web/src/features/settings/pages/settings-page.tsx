// Settings (B295): the header and one Business details button. The rest of Settings (job types,
// team access, log in) comes with its own design.
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { Button, firstBusinessWith, PageHeader } from "../../ui";
import { BusinessDetailsDrawer } from "../components/BusinessDetailsDrawer";

export function SettingsPage() {
  const businessId = firstBusinessWith(useBusinesses(), ["business.manage"]);
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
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
