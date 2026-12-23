// B449, spec 2026-12-22-2330-log-in-v4: a page with one form and a panel beside it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormPage } from "./index";

describe("@jovi/ui/web FormPage", () => {
  it("Given FormPage, then the title is the page's one h1, and the aside is hidden under 900 px", () => {
    const out = renderToStaticMarkup(
      <FormPage logo="Servlex" title="Welcome back" subtitle="Log in." aside={<p>Panel</p>}>
        <form>Fields</form>
      </FormPage>,
    );

    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toMatch(/<h1[^>]*>Welcome back<\/h1>/);
    expect(out).toMatch(/<main[^>]*>.*Fields.*<\/main>/);
    const panel = out.match(/<div class="([^"]*)"><p>Panel/)?.[1] ?? "";
    expect(panel.split(" ")).toContain("hidden");
    expect(panel).toContain("@min-[900px]:flex");
  });

  it("Given no aside, then the form is alone on the page", () => {
    const out = renderToStaticMarkup(
      <FormPage logo="Servlex" title="Hi">
        Fields
      </FormPage>,
    );

    expect(out).not.toContain("hidden");
    expect(out).toContain("Fields");
  });

  // B545, spec 2026-12-23-1555-bax-character
  it("Given a small picture, then it is beside the logo, and hidden from 900 px, where the aside shows", () => {
    const out = renderToStaticMarkup(
      <FormPage logo="Servlex" title="Hi" smallPicture={<b>Him</b>} aside={<p>Panel</p>}>
        Fields
      </FormPage>,
    );

    const small = out.match(/<div class="([^"]*)"><b>Him/)?.[1] ?? "";
    expect(small).toContain("@min-[900px]:hidden");
    expect(out.indexOf("Him")).toBeGreaterThan(out.indexOf("Servlex"));
    expect(out.indexOf("Him")).toBeLessThan(out.indexOf("<main"));
  });

  // B325, spec 2026-12-23-0041-terms-privacy-pages (Links)
  it("Given a foot, then it shows at the bottom, after the form; without one there is no empty foot", () => {
    const pageWith = (props: object) =>
      renderToStaticMarkup(
        <FormPage logo="Servlex" title="Hi" {...props}>
          Fields
        </FormPage>,
      );

    const withFoot = pageWith({ foot: <a href="/privacy">Privacy</a> });

    expect(withFoot.indexOf('<a href="/privacy">')).toBeGreaterThan(withFoot.indexOf("Fields"));
    expect(pageWith({})).not.toContain("<footer");
  });
});
