// Find is a file of its own: every page has its keys, not every visit opens it.
import { Button, Dialog } from "@jovi/ui/web";
import { type ComponentProps, useEffect, useState } from "react";
import { t } from "../../../i18n";
import type { Find } from "./Find";

let Loaded: typeof Find | null = null;

export async function loadFind(): Promise<void> {
  Loaded ??= (await import("./Find")).Find;
}

/** Mounted by the shell while Find is open. */
export function FindOpener(props: ComponentProps<typeof Find>) {
  const [isReady, setReady] = useState(Loaded !== null);
  const [hasFailed, setFailed] = useState(false);
  useEffect(() => {
    if (Loaded) return;
    loadFind().then(
      () => setReady(true),
      () => setFailed(true),
    );
  }, []);
  if (isReady && Loaded) return <Loaded {...props} />;
  if (!hasFailed) return null;
  return (
    <Dialog
      open
      title={t("find.loadFailed")}
      onOpenChange={props.onClose}
      footer={
        // An old tab after a deploy: only a fresh page knows the new file's name.
        <Button onClick={() => window.location.reload()}>{t("newJob.reload")}</Button>
      }
    />
  );
}
