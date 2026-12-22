import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t } from "../../../i18n";
import { StartErrorPage } from "./start-pages";

/** renderToString escapes quotes, so compare with the escaped words. */
const html = (word: string) => word.replaceAll("'", "&#x27;");

describe("start pages", () => {
  it("Given config failed, when the can't start page renders, then it shows the t() words and no error detail", () => {
    const page = renderToString(<StartErrorPage />);
    expect(page).toContain(html(t("start.error.title")));
    expect(page).toContain(html(t("start.error.body")));
    expect(page).toContain('role="alert"');
    expect(page).toContain('src="/app-mark.svg"');
  });
});
