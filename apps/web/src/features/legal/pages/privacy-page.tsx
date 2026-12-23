import { LegalPage } from "../components/LegalPage";
import { privacyText } from "../content/privacy";

export function PrivacyPage() {
  return <LegalPage page="privacy" text={privacyText} />;
}
