// Parts of a form in a centered Drawer (design/v4/servlex-look/2-web-uses-its-width.webp): what was picked as a card,
// what to know about it, and the title over what stands beside the form.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";

/** A form in a centered Drawer: as wide as it needs, or as its half when the Drawer has a `side`. */
export function FormColumn({ children, isBeside }: { children: ReactNode; isBeside: boolean }) {
  return (
    <div className={isBeside ? undefined : "w-[480px] max-w-full max-[600px]:w-full"}>
      {children}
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
  lines = [],
  person,
  action,
}: {
  title: string;
  line?: string | undefined;
  /** More lines under it, one thing each. */
  lines?: readonly string[];
  /** Their first letters stand before it. */
  person?: string;
  /** `TextLink`. */
  action: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      {person ? <Avatar aria-hidden="true" name={person} size="lg" /> : null}
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="m-0 text-label text-text-primary">{title}</p>{" "}
        {line ? <p className="m-0 text-body-small text-text-secondary">{line}</p> : null}
        {lines.map((one) => (
          <p key={one} className="m-0 text-body-small text-text-secondary">
            {one}
          </p>
        ))}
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
    <div className="mb-3 font-sans">
      <h3 className="m-0 text-title text-text-primary">
        {title}{" "}
        {aside ? (
          <span className="ms-2 text-body-small font-[400] text-text-secondary">{aside}</span>
        ) : null}
      </h3>
      <p role="status" className={cn("m-0 text-body-small", TONES[tone])}>
        {line}
      </p>
    </div>
  );
}
