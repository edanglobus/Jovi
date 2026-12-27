// The place of the short messages, in a file of its own: it loads with the first message, not with the page.
import { type ToastInput, ToastProvider, useToast } from "@jovi/ui/web";
import { type ReactNode, useEffect } from "react";
import { t } from "../../i18n";

/** Long enough to read it and reach Change. */
const MESSAGE_MS = 8000;

/** `null` once it was taken away; a new object is a new message. */
type Props = { message: ToastInput | null };

function Shown({ message }: Props) {
  const { show, close } = useToast();
  useEffect(() => {
    if (!message) return;
    const id = show(message);
    return () => close(id);
  }, [message, show, close]);
  return null;
}

export function MessagePlace({ message }: Props): ReactNode {
  return (
    <ToastProvider label={t("ui.messages")} closeLabel={t("ui.closeMessage")} timeout={MESSAGE_MS}>
      <Shown message={message} />
    </ToastProvider>
  );
}
