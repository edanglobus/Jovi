import { Logo } from "@jovi/ui";
import { t } from "../../i18n";

const appMark = require("../../../assets/app-mark.webp");

/** The product's icon and name. `collapsed` shows the icon only; screen readers still hear the name. */
export function AppLogo(props: { collapsed?: boolean; size?: number }) {
  return <Logo {...props} label={t("app.name")} mark={appMark} />;
}
