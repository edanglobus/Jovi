// LiveJobs port (B122): tells the web when a job of a business changed. The change carries no
// row on purpose: the dashboard only asks the API again (the app shows, the API decides).
export type LiveStatus = "connecting" | "live" | "down";

export interface LiveJobListeners {
  onChange: () => void;
  onStatus: (status: LiveStatus) => void;
}

export interface LiveJobs {
  /** Starts watching one business's jobs. Returns stop. */
  watch(businessId: string, listeners: LiveJobListeners): () => void;
}

/** No Supabase in config: the watch stays down, so the dashboard keeps its 4 s poll. */
export const unconfiguredLiveJobs: LiveJobs = {
  watch(_businessId, listeners) {
    listeners.onStatus("down");
    return () => undefined;
  },
};
