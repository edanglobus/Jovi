// B353, spec 2026-12-22-0900-ux-review: how the one page is wired. Screens and hooks don't load in
// node, so they are read from disk. What it says and asks: close-form.test.ts, close-preview.test.ts.
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { closedLines } from "./close-send";

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

describe("Close the job on one page", () => {
  it("Given a done close, then amount, parts, photo, split and email are on one page over one button", () => {
    const form = read("./components/CloseForm.tsx");
    const places = ["<PaidCard", "<PartsRow", "<PhotoRow", "<SplitCard", "close.email.label"].map(
      (part) => form.indexOf(part),
    );

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(form).toContain('t("close.sendAmount", { amount })');
    expect(t("close.sendAmount", { amount: "$185.00" })).toBe("Close job · $185.00");
  });

  it("Given a failed close, then everything typed is still there: only Cancel leaves the sheet", () => {
    const page = read("./hooks/use-close-page.ts");
    const layout = read("../../app/_layout.tsx");

    expect(page).not.toMatch(/setForm\(emptyCloseForm/);
    expect(layout).toMatch(/name="close\/\[jobId\]"[\s\S]{0,120}gestureEnabled: false/);
  });

  it("Given the API closed the job, then the phone plays success, once and never before", () => {
    const send = read("./hooks/use-close-job.ts");

    expect(send.match(/haptic\("success"\)/g)).toHaveLength(1);
    expect(send).toMatch(/if \(result\.kind === "closed"\) \{\s*haptic\("success"\);/);
  });

  it("Given a closed job, then what the customer paid, You keep and You give show from the answer", () => {
    const lines = closedLines({
      kind: "done",
      paidCents: 18500 as never,
      keepCents: 7255 as never,
      move: { kind: "you_owe", cents: 11245 as never },
    });

    expect(lines.map(({ label, amount }) => `${label} ${amount}`)).toEqual([
      "Customer paid $185.00",
      "You keep $72.55",
      "You give the business $112.45",
    ]);
  });
});
