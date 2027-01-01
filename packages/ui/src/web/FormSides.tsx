// Web FormSides (design/v4/servlex-look/2-web-uses-its-width.webp): a form and what helps to fill it, side by side
// in a centered Drawer. With no `side` it is the form alone.
import type { ReactNode } from "react";
import { cn } from "./cn";

export function FormSides({ children, side }: { children: ReactNode; side?: ReactNode }) {
  if (!side) return <div className="w-[480px] max-w-full max-[600px]:w-full">{children}</div>;
  return (
    <div className="flex items-start gap-7">
      <div className="w-[400px] shrink-0">{children}</div>
      {/* Beside a long form the day stays in view. */}
      <div className="sticky top-0 min-w-0">{side}</div>
    </div>
  );
}

const TONES = {
  plain: "text-text-secondary",
  warning: "text-status-warning",
  free: "text-step-done-text",
};

/** Plain white room for what was picked, on the form's gray. */
export function FormCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-sheet bg-bg-surface px-4 font-sans *:border-0 *:border-solid *:border-border-default *:not-first:border-t">
      {children}
    </div>
  );
}

/** One thing that was picked, and the way to pick another. */
export function FormCardRow({
  title,
  line,
  action,
}: {
  title: string;
  line?: string | undefined;
  /** `TextLink`. */
  action: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 wrap-anywhere">
        <p className="m-0 text-label text-text-primary">{title}</p>{" "}
        {line ? <p className="m-0 text-body-small text-text-secondary">{line}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** What to know about what was picked, in one line, with the way there. */
export function FormWarning({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <p
      role="status"
      className="m-0 rounded-control bg-status-warning-bg px-4 py-2 font-sans text-body-small text-status-warning"
    >
      {children} {action}
    </p>
  );
}

/** Over what stands beside the form: "Who goes? Today", and what to press or what the pick does. */
export function FormSideTitle({
  title,
  aside,
  line,
  tone,
}: {
  title: string;
  aside?: string | undefined;
  line: string;
  tone: "plain" | "warning" | "free";
}) {
  return (
    <div className="mb-2 font-sans">
      <h3 className="m-0 text-label text-text-primary">
        {title}{" "}
        {aside ? <span className="ms-2 font-[400] text-text-secondary">{aside}</span> : null}
      </h3>
      <p role="status" className={cn("m-0 text-body-small", TONES[tone])}>
        {line}
      </p>
    </div>
  );
}
