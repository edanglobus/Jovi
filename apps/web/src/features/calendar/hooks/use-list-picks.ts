import { useState } from "react";
import { EVERYONE } from "../blocks";

/** Whose jobs a phone's window lists, and if the finished ones show. Held by the page, so they stay as days change. */
export function useListPicks() {
  const [techId, setTechId] = useState<string>(EVERYONE);
  const [showsDone, setShowsDone] = useState(false);
  return { techId, setTechId, showsDone, onToggle: () => setShowsDone(!showsDone) };
}

export type HeldPicks = ReturnType<typeof useListPicks>;
