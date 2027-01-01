// "Back online. Everything is sent." above the tab bar, in the new look (B958). When: ../all-sent.ts.
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { UndoToast } from "../../shell";
import { ALL_SENT_MS, isAllSent } from "../all-sent";
import type { SavedAction } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";

export function AllSentToast() {
  const isNewLook = useIsNewLook();
  const items = useCloseOutbox()?.items;
  const before = useRef<readonly SavedAction[]>(undefined);
  const [isShown, setIsShown] = useState(false);
  useEffect(() => {
    const isNow = items !== undefined && isAllSent(before.current, items);
    before.current = items;
    setIsShown(isNow);
    if (!isNow) return;
    const timer = setTimeout(() => setIsShown(false), ALL_SENT_MS);
    return () => clearTimeout(timer);
  }, [items]);
  if (!isShown || !isNewLook) return null;
  return <UndoToast text={t("waits.allSent")} isGoodNews undo={null} onUndo={() => undefined} />;
}
