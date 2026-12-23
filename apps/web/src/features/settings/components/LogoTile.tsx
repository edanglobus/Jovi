import { Avatar } from "@jovi/ui/web";
import { t } from "../../../i18n";

/** The business's logo, or its initials on a square tile. */
export function LogoTile({ url, name }: { url: string | undefined; name: string }) {
  return url ? (
    <img src={url} alt={t("settings.logo.alt")} className="settings-logo-tile" />
  ) : (
    <Avatar name={name} className="settings-logo-tile" />
  );
}
