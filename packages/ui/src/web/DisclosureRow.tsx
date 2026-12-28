// Web DisclosureRow (design/v4/v0-release/web-help.png): a question in a GroupCard; a press shows its
// answer under it and turns the chevron.
import { useId, useState } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type DisclosureRowProps = {
  question: string;
  answer: string;
};

function Head({
  open,
  controls,
  onToggle,
  children,
}: {
  open: boolean;
  controls?: string | undefined;
  onToggle: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="m-0 box-border flex w-full cursor-pointer items-center gap-4 border-0 bg-transparent px-4 py-3 text-start font-sans text-body-small font-[500] text-text-primary outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset @min-[400px]:px-6"
    >
      <span className="min-w-0 flex-1">{children}</span>
      <span
        className={cn(
          "flex shrink-0 text-fg-icon transition-transform duration-150 motion-reduce:transition-none",
          open && "rotate-90 rtl:-rotate-90",
        )}
      >
        <Icon name="chevron-forward" />
      </span>
    </button>
  );
}

const ROW = "m-0 border-0 border-t border-solid border-border-default";

export function DisclosureRow({ question, answer }: DisclosureRowProps) {
  const [open, setOpen] = useState(false);
  const answerId = useId();
  return (
    <li className={ROW}>
      <Head open={open} controls={open ? answerId : undefined} onToggle={() => setOpen(!open)}>
        {question}
      </Head>
      {open ? (
        <p
          id={answerId}
          className="m-0 max-w-[560px] px-4 pb-4 text-pretty text-body-small text-text-secondary @min-[400px]:px-6"
        >
          {answer}
        </p>
      ) : null}
    </li>
  );
}
