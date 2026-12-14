// Startup order: config first, then the app; a bad config shows the can't start page (fail fast).
import type { AppConfig } from "@jovi/shared";

interface Start {
  load: () => Promise<AppConfig>;
  renderApp: () => void;
  renderError: () => void;
  log: (error: unknown) => void;
}

export async function start({ load, renderApp, renderError, log }: Start): Promise<void> {
  try {
    await load();
  } catch (error) {
    log(error);
    renderError();
    return;
  }
  renderApp();
}
