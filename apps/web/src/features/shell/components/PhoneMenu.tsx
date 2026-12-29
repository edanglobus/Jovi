import type { BusinessActions } from "@jovi/shared";
import { Button, NavSheet } from "@jovi/ui/web";
import { type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import { WebSidebar } from "./WebSidebar";

/** On a phone (B415): the menu button, and the whole sidebar over the page. */
export function PhoneMenu({
  pathname,
  businesses,
  onFind,
  onLogOut,
  trigger = <Button variant="secondary" icon="menu" aria-label={t("nav.openMenu")} />,
  isNewLook = false,
}: {
  pathname: string;
  businesses: BusinessActions;
  onFind?: (() => void) | undefined;
  onLogOut?: (() => void) | undefined;
  /** What opens it: a button. */
  trigger?: ReactElement;
  isNewLook?: boolean;
}) {
  // Its own state, so it never changes what the wide or narrow sidebar remembers.
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  // Closed first: a log out that fails says so on the page under the menu.
  const logOut = onLogOut
    ? () => {
        close();
        onLogOut();
      }
    : undefined;
  return (
    <NavSheet label={t("nav.menu")} open={open} onOpenChange={setOpen} trigger={trigger}>
      <WebSidebar
        pathname={pathname}
        businesses={businesses}
        collapsed={false}
        onToggle={close}
        inSheet
        onItemPicked={close}
        onFind={onFind}
        onLogOut={logOut}
        isNewLook={isNewLook}
      />
    </NavSheet>
  );
}
