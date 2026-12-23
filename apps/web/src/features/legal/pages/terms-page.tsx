import { LegalPage } from "../components/LegalPage";
import { termsText } from "../content/terms";

export function TermsPage() {
  return <LegalPage page="terms" text={termsText} />;
}
