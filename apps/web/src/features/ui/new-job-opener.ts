import { createContext, useContext } from "react";

// The shell owns the New job drawer; a page asks it to open through here, since a feature may not
// import the shell (B286). No provider (node tests, outside the shell): null, so no button.
const NewJobOpenerContext = createContext<(() => void) | null>(null);

export const NewJobOpener = NewJobOpenerContext.Provider;

/** Opens the shell's New job drawer, or null outside the shell. */
export const useOpenNewJob = (): (() => void) | null => useContext(NewJobOpenerContext);
