// Web TextPage (B325, no design: plain v4): a long text to read, with no log in and no menu. Any h2, p
// and list inside is laid out here: an app's own classes make no CSS.
import type { ReactNode } from "react";

export type TextPageProps = {
  logo: ReactNode;
  title: string;
  /** Small gray words under the title, like the date. */
  note?: string;
  /** `h2`, `p`, `ul` and `li`, side by side. */
  children: ReactNode;
  /** Links under the text. */
  foot?: ReactNode;
};

const TEXT =
  "text-body text-text-secondary [&_h2]:m-0 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-balance [&_h2]:text-title [&_h2]:text-text-primary [&_p]:m-0 [&_p]:mb-3 [&_p]:text-pretty [&_ul]:m-0 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:ps-5 [&_li]:mb-2 [&_strong]:font-[600] [&_strong]:text-text-primary [&_a]:text-body";

export function TextPage({ logo, title, note, children, foot }: TextPageProps) {
  return (
    <div className="box-border min-h-svh bg-bg-surface px-4 pt-8 pb-12 font-sans text-text-primary">
      <div className="mx-auto w-full max-w-[680px] break-words">
        <div className="flex">{logo}</div>
        <main className="pt-10">
          <h1 className="m-0 text-balance text-heading-1">{title}</h1>
          {note ? <p className="m-0 mt-1.5 text-body-small text-text-tertiary">{note}</p> : null}
          <div className={`pt-6 ${TEXT}`}>{children}</div>
        </main>
        {foot ? (
          <footer className="mt-10 border-0 border-t border-solid border-border-default pt-6">
            {foot}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
