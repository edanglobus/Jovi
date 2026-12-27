// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 12 (the old web button)
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Button, type ButtonVariant } from "./Button";

const off = (variant: ButtonVariant) =>
  renderToStaticMarkup(
    <Button variant={variant} disabled onPress={() => undefined}>
      {"Save"}
    </Button>,
  );

it("Given a button is off, then only the main one is gray, and the others stay as they are and faded", () => {
  expect(off("accent")).toContain("background:var(--color-border-default)");
  expect(off("accent")).not.toContain("opacity");
  for (const variant of ["ghost", "danger"] as const) {
    expect(off(variant)).not.toContain("--color-border-default");
    expect(off(variant)).toContain("opacity:0.5");
  }
});
