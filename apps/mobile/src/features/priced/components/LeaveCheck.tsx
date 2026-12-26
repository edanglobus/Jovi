// The question before unsaved text is lost (B485).
import { Dialog } from "@jovi/ui";
import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { t } from "../../../i18n";

/** Holds up Back, the swipe and Android's back while something is unsaved. Signing out is never held up. */
export function LeaveCheck({ hasUnsaved, body }: { hasUnsaved: boolean; body: string }) {
  const [held, setHeld] = useState<{ goOn: () => void } | null>(null);
  const [isLeaving, setLeaving] = useState(false);
  usePreventRemove(hasUnsaved && !isLeaving, ({ repeat }) => setHeld({ goOn: repeat }));
  if (!held) return null;
  const stay = () => setHeld(null);
  return (
    <Dialog
      visible
      title={t("priced.leave")}
      body={body}
      main={{ label: t("priced.stay"), onPress: stay }}
      second={{
        label: t("priced.leaveAnyway"),
        danger: true,
        onPress: () => {
          // Off first, or the page would ask again.
          setLeaving(true);
          setHeld(null);
          held.goOn();
        },
      }}
      onClose={stay}
    />
  );
}
