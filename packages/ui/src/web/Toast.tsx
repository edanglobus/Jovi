// Web Toast (Base UI): short news at the bottom start ("Lucy Hart sent to Chris"), as a side panel and
// its buttons are at the end; in a window with no room for both it is over those buttons. The viewport
// is a polite live region, F6 jumps into it, each toast closes itself after 5 s or on its X.
import { Toast as Base } from "@base-ui/react/toast";
import { type ReactNode, useCallback } from "react";
import { type BadgeTone, TONE_DOTS } from "./Badge";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON } from "./layer";

export type ToastInput = {
  title: string;
  description?: string;
  /** The dot's color, as on a Badge; success is a check. */
  tone?: BadgeTone;
  /** One thing to do about it ("Change"). Its press closes the toast. */
  action?: { label: string; onPress: () => void };
};

export type ToastProviderProps = {
  /** Names the toast region ("Notifications"). */
  label: string;
  /** Names each toast's X button. */
  closeLabel: string;
  /** Milliseconds before a toast closes itself (5000; 0 keeps it). */
  timeout?: number;
  children: ReactNode;
};

/** Wrap the app once; any child can then call `useToast().show(...)`. */
export function ToastProvider({ label, closeLabel, timeout = 5000, children }: ToastProviderProps) {
  return (
    <Base.Provider timeout={timeout} limit={3}>
      {children}
      <Base.Portal>
        <Base.Viewport
          aria-label={label}
          className="fixed start-6 bottom-6 z-[60] m-0 flex w-[360px] max-w-[calc(100vw-48px)] flex-col gap-2 outline-none min-[900px]:start-[288px] max-[1280px]:bottom-20"
        >
          <ToastList closeLabel={closeLabel} />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

/** The new look: light on dark, also the focus, as its blue ring is lost there. */
const ON_DARK =
  "look:text-text-on-action look:focus-visible:outline-2 look:focus-visible:outline-text-on-action look:focus-visible:outline-solid";

function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = Base.useToastManager();
  return toasts.map((toast) => {
    const tone = (toast.data as { tone?: BadgeTone } | undefined)?.tone;
    return (
      <Base.Root
        key={toast.id}
        toast={toast}
        className={cn(
          "m-0 box-border flex items-start gap-3 rounded-card border border-border-default bg-bg-surface p-4 font-sans text-text-primary outline-none",
          // The new look (B931, design/v4/servlex-look 37): dark, as a tooltip, so it is no card of the page.
          "look:border-transparent look:bg-text-primary look:text-text-on-action",
          "transition-[opacity,translate] duration-200 data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:opacity-0 data-limited:hidden motion-reduce:transition-none",
          "focus-visible:ring-4 focus-visible:ring-focus-ring",
          FLOAT_SHADOW,
        )}
      >
        {tone === "success" ? (
          <span className="flex shrink-0 text-status-success look:text-text-on-action">
            <Icon name="check" size={20} />
          </span>
        ) : tone ? (
          <span
            aria-hidden="true"
            className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", TONE_DOTS[tone])}
          />
        ) : null}
        <Base.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Base.Title className="m-0 text-label text-text-primary look:text-text-on-action" />
          <Base.Description className="m-0 text-body-small text-text-secondary look:text-text-on-action" />
        </Base.Content>
        <Base.Action
          className={cn(
            "m-0 shrink-0 cursor-pointer rounded-control border-0 bg-transparent p-0 font-sans text-label text-text-link outline-none hover:underline",
            // The link's blue is too dark on it.
            ON_DARK,
            "look:underline",
            // As tall as a finger needs, without moving the words.
            "relative after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']",
            "focus-visible:ring-4 focus-visible:ring-focus-ring",
          )}
        />
        <Base.Close
          aria-label={closeLabel}
          className={cn(ICON_BUTTON, "-my-1.5 -me-1.5", ON_DARK, "look:hover:text-text-primary")}
        >
          <Icon name="x" size={16} />
        </Base.Close>
      </Base.Root>
    );
  });
}

/** Shows a toast from any child of `ToastProvider`. */
export function useToast() {
  const { add, close } = Base.useToastManager();
  // Same `show` every render, so callers can list it in effect deps. It answers the id `close` takes.
  const show = useCallback(
    ({ title, description, tone, action }: ToastInput): string => {
      const id: string = add({
        title,
        description,
        data: { tone },
        ...(action && {
          actionProps: {
            children: action.label,
            onClick: () => {
              close(id);
              action.onPress();
            },
          },
        }),
      });
      return id;
    },
    [add, close],
  );
  return { show, close };
}
