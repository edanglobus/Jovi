// B919, spec 2026-12-28-1400-servlex-look: the three doors of the page that isn't there.
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { cssRules } from "../../../test/css-rules";
import { LostScene } from "./LostScene";

it("Given an address with no page, then the doors and who stands before them each have their place in the picture", () => {
  const styled = cssRules(new URL("./lost-scene.css", import.meta.url).pathname).map(
    ({ selector }) => selector,
  );
  const classes = [...renderToString(<LostScene />).matchAll(/class="([^"]+)"/g)].map(
    ([, name]) => name,
  );

  expect(classes).toHaveLength(3);
  for (const name of classes) expect(styled).toContain(`.${name}`);
});
