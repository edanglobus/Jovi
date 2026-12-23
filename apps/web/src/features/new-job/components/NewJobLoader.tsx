// The New job form is a file of its own: every page has the button, few visits open it. The shell
// asks for the file when the page is idle, so a press almost always finds it here.
import { Button, Drawer, DrawerNote } from "@jovi/ui/web";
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
  return (
    <Drawer
      open
      onOpenChange={props.onClose}
      title={t("newJob.title")}
      closeLabel={t("newJob.close")}
    >
      <DrawerNote
        role="alert"
        action={
          // An old tab after a deploy: only a fresh page knows the new file's name.
          <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
            {t("newJob.reload")}
          </Button>
        }
      >
        {t("newJob.loadFailed")}
      </DrawerNote>
    </Drawer>
  );
}
