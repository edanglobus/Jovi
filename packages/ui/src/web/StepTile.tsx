// Web StepTile (design v4 web-today-get-started): one step of a checklist, side by side in a list.
// A later step opens from its title, and the whole tile is that title's target.
import { type AnchorHTMLAttributes, cloneElement, type ReactElement, type ReactNode } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type StepTileProps = {
  icon: IconName;
  /** At the end of the top line: "Step 3", or "Done". */
  mark: string;
  title: string;
  line: string;
  /** Gray with a check in the icon's place; opens nothing. */
  done?: boolean;
  /** The title is a link there. */
  href?: string | undefined;
  /** The app's router link element; it gets the same href, classes and words. Default `<a>`. */
  render?: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>> | undefined;
  /** The title is a button (opens a drawer). */
  onOpen?: (() => void) | undefined;
  /** The next step's button, in place of the title's link. */
  action?: ReactNode;
};

// `after` stretches the target over the tile, and shows the focus ring around it.
const TARGET =
  "cursor-pointer text-inherit no-underline outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] hover:underline focus-visible:after:ring-4 focus-visible:after:ring-focus-ring";

type TitleProps = Pick<StepTileProps, "title" | "href" | "render" | "onOpen">;

function Title({ title, href, render, onOpen }: TitleProps) {
  if (href !== undefined) {
    const props = { href, className: TARGET, children: title };
    return render ? cloneElement(render, props) : <a {...props} />;
  }
  if (!onOpen) return title;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("m-0 border-0 bg-transparent p-0 text-start [font:inherit]", TARGET)}
    >
      {title}
    </button>
  );
}

export function StepTile({
  icon,
  mark,
  title,
  line,
  done = false,
  href,
  render,
  onOpen,
  action,
}: StepTileProps) {
  const opens = !done && !action;
  return (
    <li
      className={cn(
        "relative m-0 box-border flex min-w-0 list-none flex-col wrap-anywhere rounded-card border border-border-default p-4 font-sans",
        // On a phone the tiles stack, so a done step folds to one line: check, title, Done.
        done
          ? "bg-bg-page max-[600px]:flex-row max-[600px]:items-center max-[600px]:gap-3 max-[600px]:px-4 max-[600px]:py-3"
          : "bg-bg-surface",
      )}
    >
      <div
        className={cn("flex items-center justify-between gap-2", done && "max-[600px]:contents")}
      >
        <span
          aria-hidden="true"
          className={cn("flex", done ? "text-text-tertiary" : "text-text-secondary")}
        >
          <Icon name={done ? "check" : icon} />
        </span>
        <span className={cn("text-caption text-text-tertiary", done && "max-[600px]:order-last")}>
          {mark}
        </span>
      </div>
      <h3
        className={cn(
          "m-0 mt-5 text-body font-[600]",
          done ? "text-text-tertiary max-[600px]:mt-0 max-[600px]:flex-1" : "text-text-primary",
        )}
      >
        {opens ? <Title title={title} href={href} render={render} onOpen={onOpen} /> : title}
      </h3>
      <p
        className={cn("m-0 mt-1 text-body-small text-text-tertiary", done && "max-[600px]:hidden")}
      >
        {line}
      </p>
      {action && !done ? <div className="mt-auto flex pt-3">{action}</div> : null}
    </li>
  );
}
