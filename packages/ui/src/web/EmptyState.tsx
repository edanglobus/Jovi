// Web EmptyState (design v4 web-jobs-empty): nothing to show yet, or no match for a filter.
// The caller passes the action buttons as children.
import type { ReactNode } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type EmptyStateProps = {
  title: string;
  /** One or two short lines under the title. */
  body?: string;
  /** In a round tile above the title; leave out for the small "no match" look. */
  icon?: IconName;
  /** A big picture in place of the icon, with bigger words: a page's own first empty state. */
  picture?: ReactNode;
  /** The address of a 3D picture. Only the new look shows it (and loads it), beside the words or over them. */
  object?: string;
  /** The actions, in a row (a secondary Button and a tertiary one). */
  children?: ReactNode;
  className?: string;
};

/** The new look with an object: a card with the picture in one half and the words in the other. */
const OBJECT_CARD =
  "look:items-stretch look:gap-0 look:overflow-clip look:rounded-sheet look:p-0 look:text-start flat:bg-bg-hover flat:phone:bg-bg-card flat:[--pill-fill:var(--color-bg-selected)] look:@min-[640px]:grid look:@min-[640px]:min-h-80 look:@min-[640px]:grid-cols-[1.1fr_1fr]";
const OBJECT_WORDS =
  "contents look:flex look:flex-col look:items-start look:justify-center look:gap-2 look:p-6 look:@min-[900px]:px-11";

/** Bigger words under a page's own picture. */
const WORDS = {
  small: { title: "text-title", body: "max-w-[420px] text-body-small" },
  big: { title: "text-heading-1", body: "max-w-[440px] text-balance text-body" },
};

export function EmptyState({
  title,
  body,
  icon,
  picture,
  object,
  children,
  className,
}: EmptyStateProps) {
  const hasPicture = picture !== undefined;
  const words = hasPicture ? WORDS.big : WORDS.small;
  const state = (
    <section
      className={cn(
        "m-0 box-border flex flex-col items-center gap-2 px-6 py-12 text-center font-sans pictured:rounded-card pictured:bg-bg-card",
        object && OBJECT_CARD,
        className,
      )}
    >
      {object ? <ObjectPicture src={object} /> : null}
      <div className={object ? OBJECT_WORDS : "contents"}>
        {hasPicture ? (
          <div className="-mt-6 -mb-4 [&>img]:h-auto [&>img]:max-w-full">{picture}</div>
        ) : null}
        {icon && !hasPicture ? <IconTile icon={icon} className={object && "look:hidden"} /> : null}
        <h2
          className={cn(
            "m-0 text-pretty text-text-primary",
            words.title,
            object && "look:text-heading-1",
          )}
        >
          {title}
        </h2>
        {body ? (
          <p className={cn("m-0 text-text-secondary", words.body, object && "look:text-body")}>
            {body}
          </p>
        ) : null}
        {children ? (
          <div className={cn("mt-4 flex items-center gap-3", object && "look:flex-wrap")}>
            {children}
          </div>
        ) : null}
      </div>
    </section>
  );
  return object ? <div className="@container">{state}</div> : state;
}

function IconTile({ icon, className }: { icon: IconName; className: string | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mb-2 flex size-14 items-center justify-center rounded-full bg-bg-selected text-text-primary",
        className,
      )}
    >
      <Icon name={icon} size={24} />
    </span>
  );
}

/** A background, not an `img`: a browser doesn't load one that is hidden. */
function ObjectPicture({ src }: { src: string }) {
  return (
    <span
      aria-hidden="true"
      className="hidden min-h-48 bg-linear-to-b from-[color-mix(in_srgb,var(--color-step-accepted)_20%,var(--color-bg-surface))] to-[color-mix(in_srgb,var(--color-step-accepted)_7%,var(--color-bg-surface))] p-4 look:flex"
    >
      <span
        // In a tall card it keeps its size, so it never shouts.
        className="flex-1 bg-contain bg-center bg-no-repeat look:@min-[640px]:h-full look:@min-[640px]:max-h-72 look:@min-[640px]:self-center"
        style={{ backgroundImage: `url("${src}")` }}
      />
    </span>
  );
}
