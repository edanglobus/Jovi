// "No connection. Saved 2:10 PM" over what was read last, with Try again; nothing when it is fresh.
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";

export function SavedLine({ saved, onRetry }: { saved: string | null; onRetry: () => void }) {
  if (saved === null) return null;
  return <ReadNote text={saved} retry={{ label: t("money.retry"), onPress: onRetry }} />;
}
