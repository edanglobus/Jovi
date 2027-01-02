// The New job form is a file of its own: every page has the button, few visits open it. The shell
// asks for the file when the page is idle, so a press almost always finds it here.
import { Button, Dialog } from "@jovi/ui/web";
import { type ComponentProps, useEffect, useState } from "react";
import { t } from "../../../i18n";
import type { NewJobForm } from "./NewJobForm";

let Loaded: typeof NewJobForm | null = null;

export async function loadNewJob(): Promise<void> {
  Loaded ??= (await import("./NewJobForm")).NewJobForm;
}

/** Opened by the shell; the draft stays in the tab when it closes. */
export function NewJobDrawer(props: ComponentProps<typeof NewJobForm>) {
  const [isReady, setIsReady] = useState(Loaded !== null);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    if (Loaded) return;
    loadNewJob().then(
      () => setIsReady(true),
      () => setHasFailed(true),
    );
  }, []);
  if (isReady && Loaded) return <Loaded {...props} />;
  if (!hasFailed) return null;
  // A Dialog, as the search's: the side panel would stand in the web's first load for this alone.
  return (
    <Dialog
      open
      onOpenChange={props.onClose}
      title={t("newJob.title")}
      footer={
        <>
          <Button variant="secondary" onClick={props.onClose}>
            {t("newJob.close")}
          </Button>
          {/* An old tab after a deploy: only a fresh page knows the new file's name. */}
          <Button onClick={() => window.location.reload()}>{t("newJob.reload")}</Button>
        </>
      }
    >
      <p role="alert" className="m-0 text-body-small text-text-secondary">
        {t("newJob.loadFailed")}
      </p>
    </Dialog>
  );
}
