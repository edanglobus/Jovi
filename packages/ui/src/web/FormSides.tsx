// Parts of a form in a centered Drawer (design/v4/servlex-look/2-web-uses-its-width.webp): how wide it is, what
// to know about what was picked, and the title over what stands beside the form.
import type { ReactNode } from "react";

/** A form in a centered Drawer: as wide as it needs, or as its half when the Drawer has a `side`. */
export function FormColumn({ children, isBeside }: { children: ReactNode; isBeside: boolean }) {
  return (
    <div className={isBeside ? undefined : "w-[480px] max-w-full max-[600px]:w-full"}>
      {children}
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

/** Over what stands beside the form: "Who goes? Today", and a warning about the pick. */
export function FormSideTitle({
  title,
  aside,
  warning,
}: {
  title: string;
  aside?: string | undefined;
  warning?: string | undefined;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 font-sans">
      <h3 className="m-0 text-title text-text-primary">
        {title}{" "}
        {aside ? (
          <span className="ms-2 text-body-small font-[400] text-text-secondary">{aside}</span>
        ) : null}
      </h3>
      <p role="status" className="m-0 text-body-small text-status-warning">
        {warning}
      </p>
    </div>
  );
}
