import { t } from "../../../i18n";

/** The one page until the owner layout (B99): shows the app runs end to end. */
export function HomePage() {
  return (
    <main>
      <h1>{t("app.name")}</h1>
      <p>{t("app.tagline")}</p>
    </main>
  );
}

/** config.json failed: a plain message, no detail (the console has the bad names). */
export function StartErrorPage() {
  return (
    <main role="alert">
      <h1>{t("start.error.title")}</h1>
      <p>{t("start.error.body")}</p>
    </main>
  );
}
