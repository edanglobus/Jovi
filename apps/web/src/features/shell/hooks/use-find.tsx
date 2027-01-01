// Find over any page (B911): what opens it, and Find itself while it is open.
import type { BusinessActions } from "@jovi/shared";
import { useEffect, useState } from "react";
import { t } from "../../../i18n";
import { FindOpener, loadFind, useFindKey } from "../../find";
import type { OpenNewJob } from "../../ui";
import { menuPages } from "../nav";

/** Its file is asked for this long after the shell shows. */
const FIND_LOAD_MS = 1500;

export function useFind({
  businesses,
  onGo,
  onNewJob,
}: {
  businesses: BusinessActions;
  /** Opens an address of the app; without it there is no Find. */
  onGo: ((href: string) => void) | undefined;
  /** null: may not add one. */
  onNewJob: OpenNewJob | null;
}) {
  const [isOpen, setOpen] = useState(false);
  const hasFind = onGo !== undefined;
  useEffect(() => {
    if (!hasFind) return;
    // Here before it is asked for: what is typed right after the keys goes in its field.
    const timer = setTimeout(() => void loadFind().catch(() => undefined), FIND_LOAD_MS);
    return () => clearTimeout(timer);
  }, [hasFind]);
  useFindKey(hasFind, isOpen, setOpen);
  if (!onGo) return { openFind: undefined, find: null };
  const pages = menuPages(businesses).map(({ path, icon, labelKey, isInMenu }) => ({
    href: path,
    icon,
    isInMenu,
    label: t(labelKey),
  }));
  return {
    openFind: () => setOpen(true),
    find: isOpen ? (
      <FindOpener
        {...{ businesses, pages, onNewJob }}
        onOpen={onGo}
        onClose={() => setOpen(false)}
      />
    ) : null,
  };
}
