// Who a job went to, said once it did: "Lucy Hart sent to Chris", with Change. The shell has the
// messages' place; a page outside it says nothing.
import { firstNameOf } from "@jovi/shared";
import type { ToastInput } from "@jovi/ui/web";
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { personName, t } from "../../i18n";

/** A file that can't load costs only the message: the job was given all the same. */
export const loadMessagePlace = () =>
  import("./MessagePlace").then(
    (file) => ({ default: file.MessagePlace }),
    () => ({ default: () => null }),
  );
const MessagePlace = lazy(loadMessagePlace);

type Shown = {
  show: (message: ToastInput) => void;
  /** Takes this message away, or without one whichever shows. */
  clear: (message?: ToastInput) => void;
};
const MessagesContext = createContext<Shown | null>(null);

/** Around the shell. One message at a time: a newer one, whoever says it, takes the last one away. */
export function Messages({ children }: { children: ReactNode }) {
  // Undefined until the first one, so its place is not loaded before.
  const [message, setMessage] = useState<ToastInput | null | undefined>(undefined);
  const value = useMemo<Shown>(
    () => ({
      show: setMessage,
      clear: (one) => setMessage((now) => (now && (!one || one === now) ? null : now)),
    }),
    [],
  );
  return (
    <MessagesContext value={value}>
      {children}
      {message === undefined ? null : (
        <Suspense fallback={null}>
          <MessagePlace message={message} />
        </Suspense>
      )}
    </MessagesContext>
  );
}

/** Says one thing that happened, wherever the person is; null outside the shell. */
export const useSay = (): ((message: ToastInput) => void) | null =>
  useContext(MessagesContext)?.show ?? null;

export type Sent = {
  businessId: string;
  /** The customer's name; without one, the job's type. */
  what: string;
  /** The tech's full name. */
  tech: string;
  /** The person gave it to themselves. */
  isMine?: boolean;
  /** Opens the list of techs on this job; none: the message has no Change. */
  onChange?: (() => void) | undefined;
};

/**
 * Says who got a job. The message goes with the page, on another business and on another `openJobId` (the
 * job whose panel Change would work in). An answer for a business no longer shown says nothing.
 */
export function useSentMessage(businessId: string | null, openJobId: string | null = null) {
  const messages = useContext(MessagesContext);
  const own = useRef<ToastInput | null>(null);
  const current = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another job is what it goes on
  useEffect(() => {
    current.current = businessId;
    return () => {
      current.current = null;
      if (own.current !== null) messages?.clear(own.current);
      own.current = null;
    };
  }, [businessId, openJobId, messages]);
  const say = useCallback(
    ({ onChange, ...sent }: Sent) => {
      if (!messages || sent.businessId !== current.current) return;
      const tech = firstNameOf(sent.tech) || personName(null);
      const message: ToastInput = {
        title: sent.isMine
          ? t("ui.sentToMe", { what: sent.what })
          : t("ui.sentTo", { what: sent.what, tech }),
        tone: "success",
        ...(onChange && { action: { label: t("ui.sentChange"), onPress: onChange } }),
      };
      own.current = message;
      messages.show(message);
    },
    [messages],
  );
  /** Something else that worked, in words: "3 jobs canceled"; or that did not. */
  const sayDone = useCallback(
    (title: string, tone: ToastInput["tone"] = "success") => {
      if (!messages || current.current === null) return;
      own.current = { title, tone };
      messages.show(own.current);
    },
    [messages],
  );
  /** Takes any message away: the job was taken back, so what it says is no longer so. */
  const clear = useCallback(() => messages?.clear(), [messages]);
  return { say, sayDone, clear };
}
