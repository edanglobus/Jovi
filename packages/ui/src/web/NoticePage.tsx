// Web NoticePage (B478, design/v4/invite-tech/join-page.png): a page someone opens from a link, with
// no log in and no menu: a narrow column of cards on warm gray. An app's own classes make no CSS.
import type { ReactNode } from "react";
import { Card } from "./Card";

export type NoticePageProps = {
  children: ReactNode;
  /** Small gray words under the cards. */
  note?: string | undefined;
};

export function NoticePage({ children, note }: NoticePageProps) {
  return (
    <main className="@container box-border flex min-h-svh flex-col items-center bg-bg-page px-4 py-8 font-sans text-text-primary">
      <div className="flex w-full max-w-[420px] flex-col gap-4">
        {children}
        {note ? (
          <p className="m-0 text-pretty text-center text-body-small text-text-tertiary">{note}</p>
        ) : null}
      </div>
    </main>
  );
}

export type NoticeCardProps = {
  title: string;
  /** `page` (default) is the page's one h1; `section` is a smaller h2. */
  heading?: "page" | "section";
  /** An Avatar or a Logo over the title. */
  mark?: ReactNode;
  body?: string;
  /** A numbered list. */
  steps?: readonly string[];
  /** Buttons, side by side with the same width; one fills the row. */
  children?: ReactNode;
  /** Words for a computer only, seen from 600 px. */
  wideHint?: string;
};

const TEXT = "m-0 text-pretty break-words text-body text-text-secondary";

export function NoticeCard(props: NoticeCardProps) {
  const { title, heading = "page", mark, body, steps, children, wideHint } = props;
  return (
    <Card className="flex flex-col gap-4 p-5">
      {mark ? <div className="flex">{mark}</div> : null}
      {heading === "page" ? (
        <h1 className="m-0 text-balance break-words text-heading-2">{title}</h1>
      ) : (
        <h2 className="m-0 text-body font-[600]">{title}</h2>
      )}
      {body ? <p className={TEXT}>{body}</p> : null}
      {steps ? (
        <ol className={`${TEXT} pl-5`}>
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      ) : null}
      {children ? <div className="flex gap-2 [&>*]:flex-1">{children}</div> : null}
      {wideHint ? (
        <p className="m-0 hidden text-body-small text-text-tertiary @min-[600px]:block">
          {wideHint}
        </p>
      ) : null}
    </Card>
  );
}
