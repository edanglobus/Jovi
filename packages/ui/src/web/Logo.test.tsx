// Specs: agent-os/specs/2026-12-22-0800-web-shell-v4 (Logo) and 2026-12-22-2350-logo-inside-the-apps.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Logo } from "./index";

describe("@jovi/ui/web Logo", () => {
  it("Given the web's Logo, open or collapsed, then the icon is silent and the word is read once", () => {
    for (const collapsed of [false, true]) {
      const out = renderToStaticMarkup(
        <Logo label="Servlex" mark="/mark.svg" collapsed={collapsed} />,
      );

      expect(out).toMatch(/<img[^>]*src="\/mark.svg"/);
      expect(out).toMatch(/<img[^>]*alt=""/);
      expect(out).toMatch(/>Servlex</);
      expect(out.includes("sr-only")).toBe(collapsed);
      expect((out.match(/Servlex/g) ?? []).length).toBe(1);
    }
  });
});
