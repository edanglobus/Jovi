// `/setup/import`, setup step 6 (B857, design v4/import-jobs): the way to the import page, or past it.
import { Card, Icon } from "@jovi/ui/web";
import { Navigate, useSearch } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { MonthsPreview } from "../components/MonthsPreview";
import { SetupPage } from "../components/SetupPage";
import { useSetupImport } from "../hooks/use-setup-import";
import { SETUP_READY_PATH, type SetupSearch, setupBusiness } from "../setup-steps";

const PROMISES = ["setUpImport.match", "imports.promise.emails", "imports.promise.undo"] as const;

function ImportStep({ businessId }: { businessId: string }) {
  const { toImport, skip, back } = useSetupImport(businessId);
  return (
    <SetupPage
      step={6}
      title={t("setUpImport.title")}
      subtitle={t("setUpImport.subtitle")}
      previewTitle={t("setUpImport.preview")}
      preview={<MonthsPreview now={new Date()} />}
      mainLabel={t("setUpImport.main")}
      onContinue={toImport}
      other={{ label: t("setUpImport.skip"), onPress: skip }}
      onBack={back}
    >
      <Card className="setup-import">
        <h2>{t("setUpImport.any")}</h2>
        <ul>
          {PROMISES.map((key) => (
            <li key={key}>
              <Icon name="check" size={16} />
              {t(key)}
            </li>
          ))}
        </ul>
      </Card>
      <Card className="setup-import">
        <h2>{t("setUpImport.messy")}</h2>
        <p>{t("setUpImport.messyLine")}</p>
      </Card>
    </SetupPage>
  );
}

export function SetupImportPage() {
  const wanted = (useSearch({ strict: false }) as SetupSearch).businessId;
  // Display only: the API checks every call.
  const businesses = useBusinesses();
  const businessId = setupBusiness(businesses, wanted, "team.manage");
  if (businessId === null) return <Navigate to="/" replace />;
  // Not theirs to do: setup ends without it.
  if (!businesses[businessId]?.includes("import.run")) {
    return <Navigate to={SETUP_READY_PATH} search={{ businessId }} replace />;
  }
  return <ImportStep key={businessId} businessId={businessId} />;
}
