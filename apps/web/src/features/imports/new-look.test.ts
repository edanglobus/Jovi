// B921, spec 2026-12-28-1400-servlex-look: what the new look paints on the import page.
import { expect, it } from "vitest";
import { cssRules } from "../../../test/css-rules";

const rules = cssRules(new URL("./imports.css", import.meta.url).pathname);
const bodyOf = (selector: string) => {
  const found = rules.filter((rule) => rule.selector === selector);
  if (found.length === 0) throw new Error(`No rule for ${selector}`);
  return new Map(found.flatMap(({ body }) => [...body]));
};

it("Given an import, then its steps are a thick blue line whose dot is this step, as a job's", () => {
  const step = '[data-new-look="on"] .import-steps li';

  expect(bodyOf(`${step}::before`).get("block-size")).toBe("6px");
  expect(
    bodyOf(`${step}:is([data-state="past"], [data-state="now"])::before`).get("background"),
  ).toBe("var(--color-step-accepted)");
  // As wide as it is high, with half of it as its corner: a dot.
  expect(bodyOf(`${step}[data-state="now"]::before`).get("inline-size")).toBe("6px");
  expect(bodyOf(`${step}::before`).get("border-radius")).toBe("3px");
});

it("Given the columns with no drawing behind the page, then they are a table on the page; a wrong one stays red", () => {
  expect(bodyOf('[data-background="servlex"] .import-table').get("background")).toBe("none");
  // Every row alike, or a wrong one's cells stand out of line.
  expect(bodyOf('[data-background="servlex"] .import-column').get("padding-inline")).toBe("8px");
  expect(bodyOf('.import-column[data-level="error"]').get("background")).toContain("danger");
});
