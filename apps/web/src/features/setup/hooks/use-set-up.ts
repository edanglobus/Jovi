import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { getWebAuth, holdSetUpPage, useOnce } from "../../auth";
import { browserTimeZone, type SetUpForm, type SetUpLines, saveSetUp } from "../setup-steps";

/** The setup page's state (B275). Done: the gate moves to the web home. */
export function useSetUp() {
  const [form, setForm] = useState<SetUpForm>({ name: "", phone: "" });
  const [lines, setLines] = useState<SetUpLines>({});
  const [error, setError] = useState<TextKey | null>(null);
  // One business id per page visit: Continue again re-sends the same one.
  const [id] = useState(() => crypto.randomUUID());
  const { busy, once } = useOnce();

  const change = (key: keyof SetUpForm) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = () =>
    once(async () => {
      // The refreshed token holds the business before its phone is saved: keep this page up.
      const release = holdSetUpPage();
      try {
        const result = await saveSetUp(getApi(), getWebAuth().refresher, {
          form,
          id,
          timeZone: browserTimeZone(),
        });
        setLines(result.kind === "lines" ? result.lines : {});
        setError(result.kind === "error" ? result.error : null);
      } finally {
        release();
      }
    });

  return { form, lines, error, busy, setName: change("name"), setPhone: change("phone"), save };
}
