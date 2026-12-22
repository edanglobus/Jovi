// Web Toast (Base UI): short news at the bottom end ("Job closed"). The viewport is a polite live
// region, F6 jumps into it, each toast closes itself after 5 s or on its X.
import { Toast as Base } from "@base-ui/react/toast";
import { type ReactNode, useCallback } from "react";
import { type BadgeTone, TONE_DOTS } from "./Badge";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLOAT_SHADOW, ICON_BUTTON } from "./layer";

export type ToastInput = {
  title: string;
  description?: string;
  /** The dot's color, as on a Badge. */
  tone?: BadgeTone;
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
          className="fixed end-6 bottom-6 z-[60] m-0 flex w-[360px] max-w-[calc(100vw-48px)] flex-col gap-2 outline-none"
        >
          <ToastList closeLabel={closeLabel} />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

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
          "transition-[opacity,translate] duration-200 data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:opacity-0 data-limited:hidden motion-reduce:transition-none",
          "focus-visible:ring-4 focus-visible:ring-focus-ring",
          FLOAT_SHADOW,
        )}
      >
        {tone ? (
          <span
            aria-hidden="true"
            className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", TONE_DOTS[tone])}
          />
        ) : null}
        <Base.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Base.Title className="m-0 text-label text-text-primary" />
          <Base.Description className="m-0 text-body-small text-text-secondary" />
        </Base.Content>
        <Base.Close aria-label={closeLabel} className={cn(ICON_BUTTON, "-my-1.5 -me-1.5")}>
          <Icon name="x" size={16} />
        </Base.Close>
      </Base.Root>
    );
  });
}

/** Shows a toast from any child of `ToastProvider`. */
export function useToast() {
  const { add } = Base.useToastManager();
  // Same `show` every render, so callers can list it in effect deps.
  const show = useCallback(
    ({ title, description, tone }: ToastInput) => add({ title, description, data: { tone } }),
    [add],
  );
  return { show };
}
