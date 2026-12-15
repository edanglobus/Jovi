// The "Job sent" toast New job leaves for Today (B79): one at a time, gone after 4 s.
import { sentToastText } from "./dispatch-flow";

const SHOW_MS = 4000;

let text: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

export const sentToast = {
  /** Offers went out to `count` techs. */
  show(count: number) {
    text = sentToastText(count);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      text = null;
      tell();
    }, SHOW_MS);
    tell();
  },
  read: () => text,
  listen(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
