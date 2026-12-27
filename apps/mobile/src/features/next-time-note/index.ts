// Door of the next time note feature (B866): the card on both open job pages. The part is required only when
// there is a note, so a page tested in node can import this door.
import type { JobWork } from "@jovi/shared";
import { type ComponentProps, createElement } from "react";
import type * as Card from "./components/NextTimeCard";

type Props = Omit<ComponentProps<typeof Card.NextTimeCard>, "note"> & {
  /** Undefined: a copy saved by an older app. */
  note: JobWork["nextTimeNote"];
};

export function NextTimeCard({ note, ...place }: Props) {
  if (!note) return null;
  const { NextTimeCard: card } = require("./components/NextTimeCard") as typeof Card;
  return createElement(card, { key: note.id, note, ...place });
}
