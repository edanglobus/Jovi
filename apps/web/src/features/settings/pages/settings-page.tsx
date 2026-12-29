// Settings, the Business tab (B295, rows since B474, design v4/onboarding/web-settings-business): every
// setup answer as a row, edited in place one at a time, by a preview of a receipt.
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { useNarrowWindow } from "../../shell";
import { ErrorState, LoadingState, phoneText, ReceiptPreview } from "../../ui";
import "../business-settings.css";
import { AddressRow, NameRow, PhoneRow, type Typed } from "../components/ContactRows";
import { SettleUpRow, TimeZoneRow } from "../components/DayRows";
import { GoogleRow } from "../components/GoogleRow";
import { LogoRow } from "../components/LogoRow";
import { SettingsCard } from "../components/SettingRow";
import { SettingsHeader } from "../components/SettingsHeader";
import { TaxRateRow, TaxShareRow } from "../components/TaxRateRow";
import { ShareRow, TeamRow } from "../components/TeamRows";
import { useBusinessDetails } from "../hooks/use-business-details";
import { useBusinessLogo } from "../hooks/use-business-logo";
import { useOpenRow } from "../hooks/use-open-row";
import { useTeamRows } from "../hooks/use-team-rows";
import { settingsBusiness } from "../settings-tabs";
import { AccountPage } from "./account-page";

export function SettingsPage() {
  const businesses = useBusinesses();
  const businessId = settingsBusiness(businesses);
  if (!businessId) return <AccountPage />;
  return (
    <>
      <SettingsHeader picked="business" />
      <BusinessRows
        key={businessId}
        businessId={businessId}
        seesTeam={businesses[businessId]?.includes("team.manage") ?? false}
      />
    </>
  );
}

function BusinessRows({ businessId, seesTeam }: { businessId: string; seesTeam: boolean }) {
  const { business, failed, retry, save } = useBusinessDetails(businessId);
  const logo = useBusinessLogo(businessId);
  const team = useTeamRows(businessId, seesTeam);
  const { edit } = useSearch({ strict: false }) as { edit?: unknown };
  const rows = useOpenRow(edit);
  const [typed, setTyped] = useState<Typed>(null);
  const isNarrow = useNarrowWindow();
  if (!business) {
    return failed ? (
      <ErrorState isPage title={t("settings.loadFailed")} onRetry={retry} />
    ) : (
      <LoadingState label={t("settings.loading")} />
    );
  }
  const row = { rows, business, save };
  // After Cancel the saved one is back.
  const shown = (key: "name" | "phone", saved: string) =>
    typed?.row === key && rows.open === key ? typed.text : saved;
  return (
    <div className="settings-business">
      <div className="settings-lists">
        <SettingsCard title={t("settings.customers.title")} note={t("settings.customers.note")}>
          <LogoRow logo={logo} name={business.name} />
          <NameRow {...row} onTyped={setTyped} />
          <PhoneRow {...row} onTyped={setTyped} />
          <AddressRow {...row} />
          <GoogleRow {...row} />
        </SettingsCard>
        <SettingsCard title={t("settings.pay.title")} note={t("settings.pay.note")}>
          {seesTeam ? <ShareRow rows={rows} reads={team} /> : null}
          <SettleUpRow {...row} />
          {seesTeam ? <TeamRow team={team.team} /> : null}
        </SettingsCard>
        <SettingsCard title={t("settings.estimates.title")}>
          <TaxRateRow {...row} />
          <TaxShareRow {...row} />
        </SettingsCard>
        <SettingsCard title={t("settings.region.title")}>
          <TimeZoneRow {...row} />
        </SettingsCard>
      </div>
      {isNarrow ? null : (
        // Only for the eye: every word that matters is in the rows, so screen readers skip it.
        <aside aria-hidden="true" className="settings-preview">
          <p className="on-page is-bare">{t("settings.preview.title")}</p>
          <ReceiptPreview
            name={shown("name", business.name)}
            phone={shown("phone", phoneText(business.phone))}
            logoUrl={logo.state === "ready" ? (logo.logo?.url ?? null) : undefined}
            timeZone={business.timeZone}
          />
        </aside>
      )}
    </div>
  );
}
