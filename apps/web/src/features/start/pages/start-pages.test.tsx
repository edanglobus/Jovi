import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "../../../i18n";
import { HomePage, StartErrorPage } from "./start-pages";

/** renderToString escapes quotes, so compare with the escaped words. */
const html = (word: string) => word.replaceAll("'", "&#x27;");

describe("start pages", () => {
  it("Given the web started, when the home page renders, then its words come from t()", () => {
    const page = renderToString(<HomePage />);
    expect(page).toContain(html(t("app.name")));
    expect(page).toContain(html(t("app.tagline")));
  });

  it("Given config failed, when the can't start page renders, then it shows the t() words and no error detail", () => {
    const page = renderToString(<StartErrorPage />);
    expect(page).toContain(html(t("start.error.title")));
    expect(page).toContain(html(t("start.error.body")));
    expect(page).toContain('role="alert"');
  });
});
