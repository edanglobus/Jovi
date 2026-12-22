import { Logo } from "@jovi/ui/web";
import { t } from "../../i18n";

/** In `public/`: a picture holds its own colors, code only tokens. */
const APP_MARK = "/app-mark.svg";

/** The product's icon and name, the same on every page. Change it: design/brand/README.md. */
export function AppLogo({ collapsed }: { collapsed?: boolean }) {
  return <Logo label={t("shell.logo")} collapsed={collapsed} mark={APP_MARK} />;
}
