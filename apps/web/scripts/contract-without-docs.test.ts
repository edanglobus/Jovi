// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B896): room in the first load for the new look.
import { describe, expect, it } from "vitest";
import { withoutDocs } from "./contract-without-docs";

const cut = (code: string) => withoutDocs("route.ts", code);

describe("the contract without its docs", () => {
  it("Given a route, then its summary and when are empty and what a call needs stays", () => {
    const code = `export const a = defineRoute({ id: "a", path: "/v1/a", summary: "Reads a",
  errors: [{ status: 404, code: "not_found", when: "Not " + "yours" }] });`;

    expect(cut(code)).toBe(`export const a = defineRoute({ id: "a", path: "/v1/a", summary: "",
  errors: [{ status: 404, code: "not_found", when: "" }] });`);
  });

  it("Given described schemas, one in another, then only the words go and the lines stay", () => {
    const code = `const s = z.object({
  a: z.string().describe("The a").nullable(),
  b: z.object({ c: z.number().describe(\`C\`) }).describe(
    "The b",
  ),
});
const after = 1;`;

    const out = cut(code);

    expect(out).toContain("a: z.string().nullable()");
    expect(out).toContain("b: z.object({ c: z.number() })");
    expect(out).not.toContain("The b");
    expect(out.split("\n").indexOf("const after = 1;")).toBe(6);
  });

  it("Given a field named when, or words made while it runs, then they stay", () => {
    const code = "const s = z.object({ when: z.string(), summary: words(1) }).describe(`${name}`);";

    expect(cut(code)).toBe(code);
  });
});
