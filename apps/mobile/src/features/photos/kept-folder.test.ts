// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: only the person's own kept photos are
// sent or deleted)
import { describe, expect, it } from "vitest";
import { isKeptPhotoUri } from "./kept-folder";

const FOLDER = "file:///document/photos/ann/";
const ID = "0193b6a0-7c00-7000-8000-0000000000d1";

describe("kept folder", () => {
  it("Given a kept photo in the person's folder, when it is checked, then it is kept", () => {
    expect(isKeptPhotoUri(`${FOLDER}${ID}.jpg`, FOLDER)).toBe(true);
    expect(isKeptPhotoUri(`${FOLDER}${ID}.jpg`, FOLDER.slice(0, -1))).toBe(true);
  });

  it.each([
    ["another person's folder", `file:///document/photos/olive/${ID}.jpg`],
    ["a folder that starts the same", `file:///document/photos/anna/${ID}.jpg`],
    ["the picker's file", "file:///picker/IMG_0001.jpg"],
    ["a file under a sub folder", `${FOLDER}deep/${ID}.jpg`],
    ["a step up the tree", `${FOLDER}..%2F..%2Fsecret.jpg`],
    ["a plain step up", `${FOLDER}../olive/${ID}.jpg`],
    ["the folder itself", FOLDER],
    ["another kind of file", `${FOLDER}${ID}.png`],
  ])("Given %s, when it is checked, then it is not kept", (_, uri) => {
    expect(isKeptPhotoUri(uri, FOLDER)).toBe(false);
  });
});
