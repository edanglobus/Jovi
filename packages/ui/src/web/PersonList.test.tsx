// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back (shape.md, Web): the person row in a card.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ButtonLink, PersonList } from "./index";

const oakHill = { id: "1", name: "Oak Hill Realty", line: "4 jobs, last in August" };

describe("@jovi/ui/web PersonList", () => {
  it("Given people, then each is a list item with the name, the line and what is at its end, in order", () => {
    const call = <ButtonLink href="tel:+15125550001">Call</ButtonLink>;
    const nina = { id: "2", name: "Nina Alvarez", line: "2 jobs, last in July" };

    const out = renderToStaticMarkup(<PersonList rows={[{ ...oakHill, end: call }, nina]} />);

    expect(out.match(/<li\b/g)).toHaveLength(2);
    expect(out).toMatch(/Oak Hill Realty<.*4 jobs, last in August<.*tel:.*Nina Alvarez</);
    expect(out.match(/<a\b/g)).toHaveLength(1);
  });

  it("Given a person, then the initials are hidden from screen readers, so the name is read once", () => {
    const out = renderToStaticMarkup(<PersonList rows={[oakHill]} />);

    expect(out).toMatch(/<span aria-hidden="true"[^>]*><span role="img"[^>]*>.*>OH</);
    expect(out.match(/>Oak Hill Realty</g)).toHaveLength(1);
  });
});
