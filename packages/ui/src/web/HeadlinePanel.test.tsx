// B545, spec 2026-12-23-1555-bax-character: the panel beside log in.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeadlinePanel } from "./index";

describe("@jovi/ui/web HeadlinePanel", () => {
  it("Given two lines of words and a picture, then the words keep their lines and the picture is under them, on the mascot's yellow", () => {
    const out = renderToStaticMarkup(
      <HeadlinePanel title={"One.\nTwo."}>
        <img src="/a.webp" alt="" />
      </HeadlinePanel>,
    );

    expect(out).toContain("One.\nTwo.");
    expect(out).toContain("whitespace-pre-line");
    expect(out).toContain("bg-bg-mascot");
    expect(out.indexOf("<img")).toBeGreaterThan(out.indexOf("Two."));
  });
});
