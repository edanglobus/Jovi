import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { ExportBanner } from "../insights";

/** The banner after an export (B106 states); Try again only when it failed. */
export function ExportResult({
  banner,
  onRetry,
}: {
  banner: ExportBanner | null;
  onRetry: () => void;
}) {
  if (!banner) return null;
  return (
    <Banner
      type={banner.type}
      title={banner.title}
      body={banner.body}
      action={banner.retry ? { label: t("ui.error.retry"), onPress: onRetry } : undefined}
    />
  );
}
