import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TextPage } from "./index";

// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (The pages, Looks)
describe("@jovi/ui/web TextPage", () => {
  it("Given a title, a note, text and a foot, then the title is the one h1, the text is in main and the foot comes after it", () => {
    const out = renderToStaticMarkup(
      <TextPage logo="Servlex" title="Terms" note="Last updated" foot={<a href="/b">Other</a>}>
        <h2>Money</h2>
        <p>Words</p>
      </TextPage>,
    );

    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toMatch(/<main[^>]*>.*Terms.*Last updated.*Money.*Words.*<\/main>/);
    expect(out.indexOf("Other")).toBeGreaterThan(out.indexOf("</main>"));
  });

  it("Given no note and no foot, then nothing empty shows for them", () => {
    const out = renderToStaticMarkup(
      <TextPage logo="Servlex" title="Terms">
        <h2>Money</h2>
      </TextPage>,
    );

    expect(out).not.toContain("<footer");
    expect(out).not.toContain("<p");
  });
});
