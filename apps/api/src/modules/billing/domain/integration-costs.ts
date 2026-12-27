// What a call to each folder of `integrations/` is counted as. A new folder must say it here, or
// the test fails: a paid vendor is never called without the check (B677).
import type { PaidFeature } from "@jovi/shared";

export const integrationCosts: Record<string, "free" | PaidFeature> = {
  "auth-session": "free",
  email: "emails",
  "error-tracking": "free",
  "leaked-passwords": "free",
  maps: "address_search",
  pdf: "free",
  push: "free",
  sms: "texts",
  spreadsheet: "free",
  storage: "photos",
};
