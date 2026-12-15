// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: only the shrinker's own cache file
// is deleted, never any other file)
import { describe, expect, it } from "vitest";
import { createShrunkFiles } from "./shrunk-files";

const SHRUNK = "file:///cache/ImageManipulator/a1.jpg";

describe("shrunk files", () => {
  it("Given the uri the shrinker returned, when it is taken, then it may be deleted once", () => {
    const shrunk = createShrunkFiles();
    shrunk.add(SHRUNK);

    expect(shrunk.take(SHRUNK)).toBe(true);
    expect(shrunk.take(SHRUNK)).toBe(false);
  });

  it.each([
    ["another cache file", "file:///cache/ImageManipulator/b2.jpg"],
    ["a step up from the cache", "file:///cache/ImageManipulator/../../document/photos/ann/x.jpg"],
    ["the cache folder", "file:///cache/"],
  ])("Given %s, when it is taken, then it may not be deleted", (_, uri) => {
    const shrunk = createShrunkFiles();
    shrunk.add(SHRUNK);

    expect(shrunk.take(uri)).toBe(false);
  });
});
