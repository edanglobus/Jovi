// Spec: agent-os/specs/2026-12-23-1555-bax-character (B540, One place).
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MASCOT_PEEK, MASCOT_POSES } from "../index";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

describe("mascot", () => {
  it("Given the pictures folder, then it holds one picture for each pose and no other", () => {
    const pictures = readdirSync(join(root, "design/v4/bax/poses")).map((file) =>
      file.replace(/\.webp$/, ""),
    );

    expect(pictures.sort()).toEqual([...MASCOT_POSES].sort());
  });

  it("Given the peek picture, then he starts above the cut and both are inside the picture", () => {
    expect(MASCOT_PEEK.top).toBeGreaterThan(0);
    expect(MASCOT_PEEK.edge).toBeGreaterThan(MASCOT_PEEK.top);
    expect(MASCOT_PEEK.edge).toBeLessThan(1);
  });
});
