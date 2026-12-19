// Spec: agent-os/specs/2026-12-19-1200-web-uuidv7-ids (business id from uuidv7)
import { uuidv7 } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { getWebAuth, holdSetUpPage, useOnce } from "../../auth";
import { browserTimeZone, type SetUpForm, type SetUpLines, saveSetUp } from "../setup-steps";

/**
 * The setup page's state (B275). Done: `onDone(id)` runs with the made business (the root route
 * goes to step 2 with it, B285, B291) while the page is still held, then the gate shows the owner pages.
 */
export function useSetUp(onDone?: (businessId: string) => Promise<void>) {
  const [form, setForm] = useState<SetUpForm>({ name: "", phone: "" });
  const [lines, setLines] = useState<SetUpLines>({});
  const [error, setError] = useState<TextKey | null>(null);
  // One business id (UUIDv7) per page visit: Continue again re-sends the same one.
  const [id] = useState(() => uuidv7());
  const { busy, once } = useOnce();
  // Once POST may have made the business, a refreshed token (now or later) holds it before its
  // phone is saved: keep this page up until done or the page closes, through every failed try.
  const hold = useRef<(() => void) | null>(null);
  const release = () => {
    hold.current?.();
    hold.current = null;
  };
  useEffect(
    () => () => {
      hold.current?.();
      hold.current = null;
    },
    [],
  );

  const change = (key: keyof SetUpForm) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = () =>
    once(async () => {
      hold.current ??= holdSetUpPage();
      const result = await saveSetUp(getApi(), getWebAuth().refresher, {
        form,
        id,
        timeZone: browserTimeZone(),
      });
      setLines(result.kind === "lines" ? result.lines : {});
      setError(result.kind === "error" ? result.error : null);
      if (result.kind !== "done") return;
      await onDone?.(id);
      release();
    });

  return { form, lines, error, busy, setName: change("name"), setPhone: change("phone"), save };
}
