// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B919).
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ErrorState } from ".";

const html = (isPage: boolean) =>
  renderToStaticMarkup(<ErrorState isPage={isPage} onRetry={() => undefined} />);

it("Given a page that didn't load, then it has the new look's picture; given a panel in it, then only words", () => {
  expect(html(true)).toContain("works");
  expect(html(false)).not.toContain("background-image");
  for (const out of [html(true), html(false)]) {
    expect(out).toContain('role="alert"');
    expect(out).toContain("Try again");
  }
});
