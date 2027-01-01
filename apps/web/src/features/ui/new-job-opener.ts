import { createContext, useContext } from "react";

/** Who New job is opened for ("New job for this customer", B469). Never put in a URL. */
export interface NewJobCustomer {
  businessId: string;
  /** As the API sends it, or as it was typed in Find; null: not known. */
  phone: string | null;
  name: string | null;
  address: string | null;
}

/** An empty half hour of the calendar New job is opened for (B536). */
export interface NewJobSlot {
  businessId: string;
  /** In UTC. */
  scheduledAt: string;
  /** null: no tech. */
  techId: string | null;
}

/** `() => openNewJob()` is the plain opening: never pass it to `onClick` as it is. */
export type OpenNewJob = (customer?: NewJobCustomer, slot?: NewJobSlot) => void;

// The shell owns the New job drawer; a page asks it to open through here, since a feature may not
// import the shell (B286). No provider (node tests, outside the shell): null, so no button.
const NewJobOpenerContext = createContext<OpenNewJob | null>(null);

export const NewJobOpener = NewJobOpenerContext.Provider;

/** Opens the shell's New job drawer, or null outside the shell. */
export const useOpenNewJob = (): OpenNewJob | null => useContext(NewJobOpenerContext);
