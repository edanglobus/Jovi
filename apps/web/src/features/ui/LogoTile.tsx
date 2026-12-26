import { Avatar } from "@jovi/ui/web";
import { t } from "../../i18n";
import "./receipt.css";

/** The business's logo, or its initials on a square tile. A dark logo with a clear background needs a light plate in Dark. */
export function LogoTile({ url, name }: { url: string | undefined; name: string }) {
  return url ? (
    <img src={url} alt={t("logo.alt")} className="logo-tile" data-look="light" />
  ) : (
    <Avatar name={name} className="logo-tile" />
  );
}
