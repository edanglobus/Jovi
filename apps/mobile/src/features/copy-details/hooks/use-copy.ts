// Copies one text at a time and says which one for 2 seconds (B772).
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { t } from "../../../i18n";
import { copyText } from "../clipboard";

const SHOWN_MS = 2_000;

export function useCopy() {
  // A new object at each press, so a second copy of the same row starts the 2 seconds again.
  const [copied, setCopied] = useState<{ key: string } | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  return {
    copied: copied?.key ?? null,
    copy: async (key: string, text: string) => {
      if (!(await copyText(text))) return;
      setCopied({ key });
      AccessibilityInfo.announceForAccessibility(t("copy.copied"));
    },
  };
}
