// @vitest-environment happy-dom
// B449, spec 2026-12-22-2330-log-in-v4: the emailed code, one input drawn as boxes.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CodeInput } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

  it("Given CodeInput with an error, then the input is aria-invalid and described by the line, which is read out at once", () => {
    const out = html(
      <CodeInput label="Code" length={6} value="" onChange={noop} error="Wrong code" />,
    );

    expect(out).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(out).toContain("border-status-danger");
    const id = out.match(/<input[^>]*aria-describedby="([^"]*)"/)?.[1];
    expect(out).toMatch(new RegExp(`<p[^>]*id="${id}"[^>]*role="alert"[^>]*>Wrong code</p>`));
  });

  it("Given a code pasted with spaces, then all its digits arrive", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const onChange = vi.fn();
    act(() => root.render(<CodeInput label="Code" length={6} value="" onChange={onChange} />));

    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.assign(paste, { clipboardData: { getData: () => "482 193" } });
    act(() => void host.querySelector("input")?.dispatchEvent(paste));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("482193");
    act(() => root.unmount());
    host.remove();
  });
});
