import type { MouseEvent } from "react";

/**
 * A press anywhere on a row opens it; its own buttons and links do their own thing. What opens from the row, as
 * a list of techs, is in the row for React only, so it is left out too.
 */
export const rowPress =
  (onOpen: () => void) =>
  ({ target, currentTarget }: MouseEvent<HTMLElement>) => {
    const pressed = target as Element;
    if (currentTarget.contains(pressed) && !pressed.closest("button, a")) onOpen();
  };
