// B449, spec 2026-12-22-2330-log-in-v4: the emailed code, one input drawn as boxes.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeInput } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const boxes = (out: string) => [...out.matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
const noop = () => undefined;

describe("@jovi/ui/web CodeInput", () => {
  it('Given CodeInput length={6} with "4821", then four boxes are filled, and one input takes typing, paste and the browser\'s code', () => {
    const out = html(<CodeInput label="6-digit code" length={6} value="4821" onChange={noop} />);

    expect(boxes(out)).toEqual(["4", "8", "2", "1", "", ""]);
    const inputs = out.match(/<input[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toContain('aria-label="6-digit code"');
    expect(inputs[0]).toContain('maxLength="6"');
    expect(inputs[0]).toMatch(/inputmode="numeric"/i);
    expect(inputs[0]).toMatch(/autocomplete="one-time-code"/i);
    expect(inputs[0]).not.toContain("aria-invalid");
  });

  it("Given CodeInput invalid, then the input is aria-invalid", () => {
    const out = html(<CodeInput label="Code" length={6} value="" onChange={noop} invalid />);

    expect(out).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(out).toContain("border-status-danger");
  });
});
