// The message a job sent to a tech leaves for the tabs: "Lucy Hart sent to Chris" with Change. One at a time,
// gone after 6 s, as there is something to press. Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes
import { changeRoute } from "./routes";

const SHOW_MS = 6000;

interface AssignedToastView {
  text: string;
  /** Where Change leads. */
  route: ReturnType<typeof changeRoute>;
}

let view: AssignedToastView | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const set = (next: AssignedToastView | null) => {
  if (timer) clearTimeout(timer);
  timer = next && setTimeout(() => set(null), SHOW_MS);
  view = next;
  for (const listener of listeners) listener();
};

export const assignedToast = {
  show: (text: string, jobId: string, businessId: string) =>
    set({ text, route: changeRoute(jobId, businessId) }),
  /** Change was pressed, or the person leaves: it names a customer. */
  clear: () => set(null),
  read: () => view,
  listen(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
