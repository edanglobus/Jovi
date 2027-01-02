// B353, spec 2026-12-22-0900-ux-review: how the one page is wired. Screens and hooks don't load in
// node, so they are read from disk. What it says and asks: close-form.test.ts, close-preview.test.ts.
import type { JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { closedLines, closedSummary } from "./close-send";

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

describe("Close the job on one page", () => {
  it("Given a done close, then amount, split, tax, parts, photo, the note for next time and email are on one page over one button", () => {
    const form = read("./components/CloseForm.tsx");
    const places = [
      "<Paid",
      "<SplitCard",
      "<TaxRow",
      "<PartsRow",
      "<PhotoRow",
      "<NextTime",
      "close.email.label",
    ].map((part) => form.indexOf(part));

    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(form).toContain('t("close.sendAmount", { amount })');
    expect(t("close.sendAmount", { amount: "$185.00" })).toBe("Close job, $185.00");
  });

  it("Given a failed close, then everything typed is still there: only Cancel leaves the sheet", () => {
    const page = read("./hooks/use-close-page.ts");
    // One space between words, so a longer line that wraps reads the same.
    const layout = read("../../app/_layout.tsx").replace(/\s+/g, " ");

    expect(page).not.toMatch(/setForm\(emptyCloseForm/);
    expect(layout).toContain(
      "const closeOptions = isNewLook ? overPageOptions : lockedSheetOptions(Platform.OS);",
    );
    expect(layout).toContain('name="close/[jobId]" options={closeOptions}');
    // The page stays in sight behind these too (B939).
    for (const name of ["hand-back/[jobId]", "question-line/[jobId]"]) {
      expect(layout).toContain(`name="${name}" options={isNewLook ? overPageOptions : {}}`);
    }
    expect(layout).toContain('name="past-job/fix/[jobId]" options={closeOptions}');
  });

  it("Given a part that waits when Close job is pressed, then its lines stay open while it is fixed and the note is next to the button", () => {
    const page = read("./hooks/use-close-page.ts");

    expect(page).toMatch(/"part_waits"\) \{\s*setPartWaits\(true\);\s*setPartsOpen\(true\);/);
    expect(read("./components/PartsRow.tsx")).not.toContain("partWaits");
    expect(read("./components/CloseForm.tsx")).toContain(
      'if (partWaits) return t("close.partWaits")',
    );
  });

  it("Given the API closed the job, then the phone plays success, once and never before", () => {
    const send = read("./hooks/use-close-job.ts");

    expect(send.match(/haptic\("success"\)/g)).toHaveLength(1);
    expect(send).toMatch(/if \(result\.kind === "closed"\) \{\s*haptic\("success"\);/);
  });

  it("Given a closed job, then what the customer paid, You keep and You owe show from the answer", () => {
    const lines = closedLines({
      kind: "done",
      paid: { amountCents: 18500 },
      keepCents: 7255 as never,
      move: { kind: "you_owe", cents: 11245 as never },
    });

    expect(lines.map(({ label, amount }) => `${label} ${amount}`)).toEqual([
      "Customer paid $185.00",
      "You keep $72.55",
      "You owe the business $112.45",
    ]);
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given an owner closed their own job, then it all goes to the business, no line is between them, and the title says no split", () => {
    const summary = closedSummary({
      result: "done",
      money: { amountCents: 14000, techPercent: 0, techShareCents: 0, balanceChangeCents: 0 },
    } as JobClose);

    const lines = summary.kind === "no_split" ? closedLines(summary) : [];

    expect(lines.map(({ label, amount }) => `${label} ${amount}`)).toEqual([
      "Customer paid $140.00",
      "Goes to the business $140.00",
    ]);
    expect(t("close.doneNoSplit")).toBe("Job closed");
    expect(read("./components/CloseEnd.tsx")).toContain(
      'summary.kind === "no_split" ? "close.doneNoSplit" : "close.doneTitle"',
    );
  });

  // A close saved with no signal cheers too since the design changes of Dec 27 (4): the tech's work is done.
  it("Given a closed job, then the split shows at once under the mascot and Next job works right away; a failed or canceled close has no cheer (B543)", () => {
    const end = read("./components/CloseEnd.tsx");
    const part = (name: string) => end.split(`function ${name}(`)[1]?.split("\n}\n")[0] ?? "";

    expect(part("Closed")).toContain("lines={closedLines(summary, jobName)}");
    expect(part("Closed").indexOf('summary.kind === "canceled"')).toBeLessThan(
      part("Closed").indexOf("<Cheer"),
    );
    expect(part("Cheer")).toMatch(/<MascotCheer[\s\S]*<MoneyLines lines=\{lines\}/);
    expect(part("Cheer")).toMatch(/<Button onPress=\{onDone\}>\{t\("close\.nextJob"\)\}/);
    expect(end.match(/<MascotCheer/g)).toHaveLength(1);
    expect(part("Saved")).toMatch(/body\.result !== "done"[\s\S]*<SavedShort[\s\S]*<Cheer/);
    expect(part("SavedShort") + part("End")).not.toMatch(/Mascot|Cheer/);
    expect(read("./components/CloseForm.tsx")).not.toContain("Mascot");
  });

  it("Given the page and the parts lines, then they use the same blank rules as the body", () => {
    const editor = read("./components/PartsEditor.tsx");
    const page = read("./hooks/use-close-page.ts");

    expect(editor).toContain("const name = partName(part);");
    expect(editor).toContain("isPartTyped(part)");
    expect(page).toContain('triedReason && cleanLines(reason) === ""');
  });
});
