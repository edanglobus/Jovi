// B917, spec 2026-12-28-1400-servlex-look (Log in and the first day on the web).
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LogoPanel } from "./index";

it("Given a LogoPanel, then the whole logo is silent over the two lines, and no heading competes with the form's", () => {
  const out = renderToStaticMarkup(<LogoPanel title="Your day, sorted" body="Jobs and money." />);

  expect(out).toMatch(/<svg aria-hidden="true"/);
  expect(out).toContain('stroke-dashoffset="0"');
  expect(out).toContain("Your day, sorted");
  expect(out).toContain("Jobs and money.");
  expect(out).not.toMatch(/<h\d/);
});
