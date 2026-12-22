// Web PageHeader (Ledger v4.4): the page's one <h1>, a subtitle under it, actions at the end.
import type { ReactNode } from "react";

export type PageHeaderProps = {
  title: string;
  /** Above the title: the way back, e.g. "Jobs / #1042". */
  eyebrow?: ReactNode;
  /** Beside the title: a Badge. */
  badge?: ReactNode;
  subtitle?: string;
  /** Buttons in a row at the end, top aligned with the title; under it on a phone (B416). */
  actions?: ReactNode;
};

export function PageHeader({ title, eyebrow, badge, subtitle, actions }: PageHeaderProps) {
  const heading = <h1 className="m-0 text-heading-1 text-text-primary">{title}</h1>;
  return (
    <header className="m-0 mb-8 box-border flex items-start justify-between gap-4 font-sans max-[600px]:flex-wrap">
      <div className="flex min-w-0 flex-col gap-1 max-[600px]:w-full">
        {eyebrow ? <div className="text-body-small text-text-secondary">{eyebrow}</div> : null}
        {badge ? (
          <div className="flex flex-wrap items-center gap-x-5">
            {heading}
            {badge}
          </div>
        ) : (
          heading
        )}
        {subtitle ? <p className="m-0 text-body-small text-text-secondary">{subtitle}</p> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-3 max-[600px]:shrink max-[600px]:flex-wrap">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
